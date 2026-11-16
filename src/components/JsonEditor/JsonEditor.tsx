'use client';

import React, { useCallback, useEffect, useMemo, useState, useRef } from 'react';
import Editor, { OnMount, OnChange, Monaco } from '@monaco-editor/react';
import { useTheme, useSettings, useLanguage } from '@/contexts';
import type { JsonValidationResult } from '@/types';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { editor } from 'monaco-editor';
import { defineMonacoTheme, getSyntaxColors } from '@/utils/monacoTheme';
import { findJwtAtOffset, formatJwtPayloadHoverMarkdown, parseJwt } from '@/utils/jwt';
import { findEpochHoverAtPosition } from '@/utils/epochHover';
import { scaledEditorChrome, scaledFontSize } from '@/utils/zoom';
import { fitContentHoverToEditor } from '@/utils/monacoHover';
import { useContentZoom } from '@/hooks/useContentZoom';
import { ZoomNeutral } from '@/components/ui/ZoomNeutral';

interface JsonEditorProps {
    value: string;
    onChange: (value: string) => void;
    validation: JsonValidationResult;
}

type JsonValueType = 'string' | 'number' | 'boolean' | 'null' | 'object' | 'array';

interface KeyDecorationSpec {
    start: number;
    end: number;
    type: JsonValueType;
}

interface ParseResult {
    type: JsonValueType;
    end: number;
}

function skipWhitespace(source: string, index: number): number {
    let cursor = index;
    while (cursor < source.length && /\s/.test(source[cursor])) {
        cursor++;
    }
    return cursor;
}

function findStringEnd(source: string, start: number): number {
    let cursor = start + 1;
    while (cursor < source.length) {
        if (source[cursor] === '\\') {
            cursor += 2;
            continue;
        }
        if (source[cursor] === '"') {
            return cursor;
        }
        cursor++;
    }
    return -1;
}

function findNumberEnd(source: string, start: number): number {
    let cursor = start;

    if (source[cursor] === '-') cursor++;
    if (cursor >= source.length || !/\d/.test(source[cursor])) return -1;

    while (cursor < source.length && /\d/.test(source[cursor])) cursor++;

    if (source[cursor] === '.') {
        cursor++;
        if (cursor >= source.length || !/\d/.test(source[cursor])) return -1;
        while (cursor < source.length && /\d/.test(source[cursor])) cursor++;
    }

    if (source[cursor] === 'e' || source[cursor] === 'E') {
        cursor++;
        if (source[cursor] === '+' || source[cursor] === '-') cursor++;
        if (cursor >= source.length || !/\d/.test(source[cursor])) return -1;
        while (cursor < source.length && /\d/.test(source[cursor])) cursor++;
    }

    return cursor - 1;
}

function matchLiteral(source: string, index: number, literal: 'true' | 'false' | 'null'): number {
    return source.slice(index, index + literal.length) === literal ? index + literal.length : -1;
}

function collectJsonKeyDecorations(source: string): KeyDecorationSpec[] {
    const decorations: KeyDecorationSpec[] = [];

    const parseValue = (index: number): ParseResult | null => {
        const cursor = skipWhitespace(source, index);
        if (cursor >= source.length) return null;

        const current = source[cursor];

        if (current === '"') {
            const end = findStringEnd(source, cursor);
            return end === -1 ? null : { type: 'string', end: end + 1 };
        }

        if (current === '{') {
            return parseObject(cursor);
        }

        if (current === '[') {
            return parseArray(cursor);
        }

        if (current === 't') {
            const end = matchLiteral(source, cursor, 'true');
            return end === -1 ? null : { type: 'boolean', end };
        }

        if (current === 'f') {
            const end = matchLiteral(source, cursor, 'false');
            return end === -1 ? null : { type: 'boolean', end };
        }

        if (current === 'n') {
            const end = matchLiteral(source, cursor, 'null');
            return end === -1 ? null : { type: 'null', end };
        }

        const numberEnd = findNumberEnd(source, cursor);
        return numberEnd === -1 ? null : { type: 'number', end: numberEnd + 1 };
    };

    const parseObject = (index: number): ParseResult | null => {
        let cursor = index + 1;

        while (cursor < source.length) {
            cursor = skipWhitespace(source, cursor);
            if (source[cursor] === '}') {
                return { type: 'object', end: cursor + 1 };
            }

            if (source[cursor] !== '"') return null;
            const keyStart = cursor;
            const keyEnd = findStringEnd(source, cursor);
            if (keyEnd === -1) return null;

            cursor = skipWhitespace(source, keyEnd + 1);
            if (source[cursor] !== ':') return null;

            const valueResult = parseValue(cursor + 1);
            if (!valueResult) return null;

            decorations.push({
                start: keyStart,
                end: keyEnd + 1,
                type: valueResult.type,
            });

            cursor = skipWhitespace(source, valueResult.end);
            if (source[cursor] === ',') {
                cursor++;
                continue;
            }

            if (source[cursor] === '}') {
                return { type: 'object', end: cursor + 1 };
            }

            return null;
        }

        return null;
    };

    const parseArray = (index: number): ParseResult | null => {
        let cursor = index + 1;

        while (cursor < source.length) {
            cursor = skipWhitespace(source, cursor);
            if (source[cursor] === ']') {
                return { type: 'array', end: cursor + 1 };
            }

            const valueResult = parseValue(cursor);
            if (!valueResult) return null;

            cursor = skipWhitespace(source, valueResult.end);
            if (source[cursor] === ',') {
                cursor++;
                continue;
            }

            if (source[cursor] === ']') {
                return { type: 'array', end: cursor + 1 };
            }

            return null;
        }

        return null;
    };

    const root = parseValue(0);
    return root ? decorations : [];
}

export function JsonEditor({ value, onChange, validation }: JsonEditorProps) {
    const { theme } = useTheme();
    const { settings } = useSettings();
    const [zoomLevel] = useContentZoom();
    const { t } = useLanguage();
    const [isLoading, setIsLoading] = useState(true);
    const [currentThemeName, setCurrentThemeName] = useState<string>('vs-dark');
    const monacoRef = useRef<Monaco | null>(null);
    const editorRef = useRef<editor.IStandaloneCodeEditor | null>(null);
    const keyDecorationsRef = useRef<editor.IEditorDecorationsCollection | null>(null);
    const hoverProviderRef = useRef<{ dispose: () => void } | null>(null);
    const syntaxColors = useMemo(
        () => getSyntaxColors(theme.color, theme.mode),
        [theme.color, theme.mode]
    );
    const syntaxColorVars = useMemo<React.CSSProperties>(() => ({
        ['--json-key-string' as string]: syntaxColors.keyString,
        ['--json-key-number' as string]: syntaxColors.keyNumber,
        ['--json-key-boolean' as string]: syntaxColors.keyBoolean,
        ['--json-key-null' as string]: syntaxColors.keyNull,
        ['--json-key-object' as string]: syntaxColors.keyObject,
        ['--json-key-array' as string]: syntaxColors.keyArray,
    }), [syntaxColors]);

    const registerJwtHoverProvider = useCallback(() => {
        if (!monacoRef.current) return;

        hoverProviderRef.current?.dispose();
        hoverProviderRef.current = monacoRef.current.languages.registerHoverProvider('json', {
            provideHover(
                model: editor.ITextModel,
                position: { readonly lineNumber: number; readonly column: number }
            ) {
                // 1. Check if hovering over raw JWT Token
                const match = findJwtAtOffset(model.getValue(), model.getOffsetAt(position));
                if (match) {
                    const start = model.getPositionAt(match.start);
                    const end = model.getPositionAt(match.end);
                    const hoverMarkdown = formatJwtPayloadHoverMarkdown(match.token);
                    if (hoverMarkdown) {
                        return {
                            range: new monacoRef.current!.Range(
                                start.lineNumber,
                                start.column,
                                end.lineNumber,
                                end.column
                            ),
                            contents: [
                                { value: '**JWT Payload**' },
                                { value: hoverMarkdown },
                            ],
                        };
                    }
                }

                // 2. Check if hovering over a Unix Epoch Timestamp
                const epochHover = findEpochHoverAtPosition(model, position, monacoRef.current!);
                if (epochHover) {
                    return epochHover;
                }

                return null;
            },
        });
    }, []);

    const handleEditorMount: OnMount = (editor, monaco) => {
        setIsLoading(false);
        monacoRef.current = monaco;
        editorRef.current = editor;
        keyDecorationsRef.current = editor.createDecorationsCollection();

        // JWT/epoch hover'i Monaco'nun 250px sinirina takilmasin; editor alanina gore acilsin.
        // Monaco ic yapisi degismisse sessizce varsayilana doner (bkz. utils/monacoHover.ts).
        fitContentHoverToEditor(editor);

        // Configure JSON language defaults
        monaco.languages.json.jsonDefaults.setDiagnosticsOptions({
            validate: true,
            allowComments: false,
            trailingCommas: 'error'
        });

        // Double-click selects the whole quoted value (URLs, JWTs, sentences) instead of a single
        // word. Single clicks and arrow keys stay untouched so values can be edited char by char.
        editor.onMouseDown((e) => {
            const position = e.target.position;
            if (e.event.detail !== 2 || !position) return;

            const model = editor.getModel();
            if (!model) return;

            const lineNumber = position.lineNumber;
            const lineText = model.getLineContent(lineNumber);
            const column = position.column - 1; // 0-based caret offset

            for (let i = 0; i < lineText.length; i++) {
                if (lineText[i] !== '"') continue;

                let end = i + 1;
                while (end < lineText.length && lineText[end] !== '"') {
                    end += lineText[end] === '\\' ? 2 : 1;
                }
                if (end >= lineText.length) return;

                if (column >= i && column <= end + 1) {
                    if (end === i + 1) return; // empty string: keep Monaco's selection
                    // Monaco applies its own word selection on this mousedown; override it afterwards
                    setTimeout(() => editor.setSelection({
                        startLineNumber: lineNumber,
                        startColumn: i + 2,
                        endLineNumber: lineNumber,
                        endColumn: end + 1,
                    }), 0);
                    return;
                }
                i = end;
            }
        });

        // Native Monaco paste listener: decode only when the entire pasted content is a JWT
        editor.onDidPaste(() => {
            setTimeout(() => {
                const model = editor.getModel();
                if (!model) return;
                const currentText = model.getValue();

                let isJsonObjectOrArray = false;
                try {
                    const parsed = JSON.parse(currentText);
                    if (parsed && typeof parsed === 'object') {
                        isJsonObjectOrArray = true;
                    }
                } catch {
                    isJsonObjectOrArray = false;
                }

                if (isJsonObjectOrArray) return;

                const decoded = parseJwt(currentText);
                if (!decoded) return;

                let isAlreadyDecodedJwtObj = false;
                try {
                    const obj = JSON.parse(currentText);
                    if (obj && typeof obj === 'object' && 'header' in obj && 'payload' in obj) {
                        isAlreadyDecodedJwtObj = true;
                    }
                } catch {
                    isAlreadyDecodedJwtObj = false;
                }

                if (!isAlreadyDecodedJwtObj) {
                    const formatted = JSON.stringify(decoded, null, 2);
                    editor.setValue(formatted);
                    onChange(formatted);
                }
            }, 20);
        });

        // Define and apply initial custom theme
        const themeName = defineMonacoTheme(monaco, theme.color, theme.mode);
        monaco.editor.setTheme(themeName);
        setCurrentThemeName(themeName);
        registerJwtHoverProvider();
    };

    // Update theme when color or mode changes
    useEffect(() => {
        if (monacoRef.current && editorRef.current) {
            const themeName = defineMonacoTheme(monacoRef.current, theme.color, theme.mode);
            monacoRef.current.editor.setTheme(themeName);
            setCurrentThemeName(themeName);
        }
    }, [theme.color, theme.mode]);

    useEffect(() => {
        if (!editorRef.current || !monacoRef.current) return;

        const model = editorRef.current.getModel();
        if (!model || !validation.valid || !value.trim()) {
            keyDecorationsRef.current?.set([]);
            return;
        }

        const keyDecorations = collectJsonKeyDecorations(value).map((item) => ({
            range: new monacoRef.current!.Range(
                model.getPositionAt(item.start).lineNumber,
                model.getPositionAt(item.start).column,
                model.getPositionAt(item.end).lineNumber,
                model.getPositionAt(item.end).column
            ),
            options: {
                inlineClassName: `json-editor-key json-editor-key-${item.type}`,
            },
        }));

        keyDecorationsRef.current?.set(keyDecorations);
    }, [value, validation.valid, theme.color, theme.mode]);

    useEffect(() => {
        return () => {
            keyDecorationsRef.current?.clear();
            hoverProviderRef.current?.dispose();
        };
    }, []);

    // Keep Monaco Editor internal model in sync when parent transforms value (e.g. JWT parsing)
    useEffect(() => {
        if (editorRef.current) {
            const currentValue = editorRef.current.getValue();
            if (currentValue !== value) {
                editorRef.current.setValue(value);
            }
        }
    }, [value]);

    const handleChange: OnChange = (newValue) => {
        onChange(newValue || '');
    };

    return (
        <div className="editor-container" style={syntaxColorVars}>
            {/* Status Bar */}
            <div className="editor-status">
                {value.trim() === '' ? (
                    <span className="status-empty">{t.editor.pasteOrType}</span>
                ) : validation.valid ? (
                    <span className="status-valid">
                        <CheckCircle2 size={14} />
                        {t.editor.validJson}
                    </span>
                ) : (
                    <span className="status-invalid">
                        <AlertCircle size={14} />
                        {validation.error}
                        {validation.line && ` (Line ${validation.line})`}
                    </span>
                )}
            </div>

            {/* Editor */}
            <div className="editor-wrapper">
                {isLoading && (
                    <div className="editor-loading">
                        <div className="loading-spinner" />
                    </div>
                )}
                <ZoomNeutral zoomLevel={zoomLevel}>
                <Editor
                    height="100%"
                    defaultLanguage="json"
                    value={value}
                    onChange={handleChange}
                    onMount={handleEditorMount}
                    theme={currentThemeName}
                    options={{
                        fontSize: scaledFontSize(settings.fontSize, zoomLevel),
                        tabSize: settings.indentSize,
                        wordWrap: settings.wordWrap ? 'on' : 'off',
                        lineNumbers: settings.lineNumbers ? 'on' : 'off',
                        minimap: { enabled: settings.minimap },
                        scrollBeyondLastLine: false,
                        automaticLayout: true,
                        formatOnPaste: false,
                        formatOnType: false,
                        folding: true,
                        foldingStrategy: 'indentation',
                        renderLineHighlight: 'line',
                        cursorBlinking: 'smooth',
                        smoothScrolling: true,
                        ...scaledEditorChrome(zoomLevel, 16),
                        fontLigatures: true,
                        wordSeparators: ' \t\r\n',
                        bracketPairColorization: { enabled: true },
                        guides: {
                            bracketPairs: true,
                            indentation: true
                        }
                    }}
                    loading={null}
                />
                </ZoomNeutral>
            </div>
        </div>
    );
}
