import type { JsonValidationResult } from '@/types';
import { parseJwt } from './jwt.ts';

export interface FormatOptions {
    ignoreNull?: boolean;
    ignoreDefaultDates?: boolean;
    ignoreZeros?: boolean;
    ignoreEmptyArrays?: boolean;
    convertDotNetDates?: boolean;
    trim?: boolean;
}

/**
 * Format JSON string with specified indentation.
 * Also expands nested JSON strings (JSON-in-JSON) into proper objects.
 * Tolerates trailing invalid characters (commas, semicolons, etc.) after valid JSON.
 */
export function formatJson(input: string, indent: number = 2, options: FormatOptions = {}): string {
    const candidates = buildParseCandidates(input);
    for (const candidate of candidates) {
        try {
            const parsed = JSON.parse(candidate);
            const expanded = expandJsonStrings(parsed);
            const filtered = applyFilters(expanded, options);
            return JSON.stringify(filtered, null, indent);
        } catch {
            // try next candidate
        }
    }
    throw new Error('Invalid JSON');
}

/**
 * Strip trailing non-JSON characters (commas, semicolons, whitespace, etc.)
 * that commonly appear in log outputs.
 */
function stripTrailingJunk(input: string): string {
    return input.replace(/[\s,;]+$/, '');
}

function buildParseCandidates(input: string): string[] {
    const stripped = stripTrailingJunk(input);
    const repaired = repairJsonLikeInput(stripped);
    const candidates = [input, stripped, repaired, wrapAsArray(stripped), wrapAsArray(repaired)];
    const jwtParsed = parseJwt(stripped);
    if (jwtParsed) {
        candidates.unshift(JSON.stringify(jwtParsed));
    }
    return candidates;
}

function tryParseJsonLikeString(input: string): unknown | null {
    for (const candidate of buildParseCandidates(input)) {
        try {
            return JSON.parse(candidate);
        } catch {
            // try next candidate
        }
    }

    return null;
}

type RepairContext =
    | { type: 'object'; expect: 'keyOrEnd' | 'colon' | 'value' | 'commaOrEnd' }
    | { type: 'array'; expect: 'valueOrEnd' | 'commaOrEnd' };

/**
 * Repairs common JSON-like defects before parsing.
 * Currently focuses on bareword values such as `Error` that should be strings.
 */
function repairJsonLikeInput(input: string): string {
    const result: string[] = [];
    const stack: RepairContext[] = [];
    let rootExpect: 'value' | 'commaOrEnd' = 'value';
    let i = 0;

    const markValueComplete = () => {
        const current = stack[stack.length - 1];
        if (!current) {
            rootExpect = 'commaOrEnd';
            return;
        }

        if (current.type === 'object' && current.expect === 'value') {
            current.expect = 'commaOrEnd';
        }

        if (current.type === 'array' && current.expect === 'valueOrEnd') {
            current.expect = 'commaOrEnd';
        }
    };

    const isValueExpected = () => {
        const current = stack[stack.length - 1];
        if (!current) return rootExpect === 'value';
        if (current.type === 'object') return current.expect === 'value';
        return current.expect === 'valueOrEnd';
    };

    while (i < input.length) {
        const ch = input[i];

        if (ch === '"') {
            const end = findStringEnd(input, i);
            if (end === -1) {
                result.push(input.slice(i));
                break;
            }

            result.push(input.slice(i, end + 1));

            const current = stack[stack.length - 1];
            if (current?.type === 'object' && current.expect === 'keyOrEnd') {
                current.expect = 'colon';
            } else if (isValueExpected()) {
                markValueComplete();
            }

            i = end + 1;
            continue;
        }

        if (/\s/.test(ch)) {
            result.push(ch);
            i++;
            continue;
        }

        if (ch === '{') {
            result.push(ch);
            stack.push({ type: 'object', expect: 'keyOrEnd' });
            i++;
            continue;
        }

        if (ch === '[') {
            result.push(ch);
            stack.push({ type: 'array', expect: 'valueOrEnd' });
            i++;
            continue;
        }

        if (ch === '}') {
            result.push(ch);
            stack.pop();
            markValueComplete();
            i++;
            continue;
        }

        if (ch === ']') {
            result.push(ch);
            stack.pop();
            markValueComplete();
            i++;
            continue;
        }

        if (ch === ':') {
            result.push(ch);
            const current = stack[stack.length - 1];
            if (current?.type === 'object' && current.expect === 'colon') {
                current.expect = 'value';
            }
            i++;
            continue;
        }

        if (ch === ',') {
            result.push(ch);
            const current = stack[stack.length - 1];
            if (!current) {
                rootExpect = 'value';
            } else if (current.type === 'object') {
                current.expect = 'keyOrEnd';
            } else {
                current.expect = 'valueOrEnd';
            }
            i++;
            continue;
        }

        if (!isValueExpected()) {
            result.push(ch);
            i++;
            continue;
        }

        if (ch === '-' || (ch >= '0' && ch <= '9')) {
            const end = findNumberEnd(input, i);
            if (end === -1) {
                result.push(ch);
                i++;
                continue;
            }

            result.push(input.slice(i, end + 1));
            markValueComplete();
            i = end + 1;
            continue;
        }

        const literal = readBareToken(input, i);
        if (!literal) {
            result.push(ch);
            i++;
            continue;
        }

        if (literal === 'true' || literal === 'false' || literal === 'null') {
            result.push(literal);
        } else {
            result.push(JSON.stringify(literal));
        }

        markValueComplete();
        i += literal.length;
    }

    return result.join('');
}

function readBareToken(input: string, start: number): string | null {
    if (!/[A-Za-z_]/.test(input[start])) {
        return null;
    }

    let end = start + 1;
    while (end < input.length && /[A-Za-z0-9_.-]/.test(input[end])) {
        end++;
    }

    return input.slice(start, end);
}

/**
 * Detect multiple JSON values without surrounding [] brackets and/or missing commas.
 * Inserts commas between adjacent values and wraps in array.
 * E.g.: {"a":1} {"b":2} → [{"a":1},{"b":2}]
 */
function wrapAsArray(input: string): string {
    const trimmed = input.trim();
    // Only process if it doesn't already start with [
    if (trimmed.startsWith('[')) return input;
    // Check if it looks like it starts with a JSON value
    if (!(trimmed.startsWith('{') || trimmed.startsWith('"') || /^[\d\-]/.test(trimmed))) {
        return input;
    }

    // Insert missing commas between adjacent JSON values
    // e.g. } { → }, { or } \n { → }, \n {
    const fixed = insertMissingCommas(trimmed);
    return '[' + fixed + ']';
}

/**
 * Insert commas between adjacent JSON values where commas are missing.
 * Handles: }\s*{ , ]\s*{ , }\s*[ , ]\s*[ , }\s*" , etc.
 * Respects string literals and nested structures.
 */
function insertMissingCommas(input: string): string {
    const result: string[] = [];
    let i = 0;
    const len = input.length;

    while (i < len) {
        // Skip whitespace
        if (/\s/.test(input[i])) {
            result.push(input[i]);
            i++;
            continue;
        }

        // Find the end of the current JSON value
        const end = findJsonValueEnd(input, i);
        if (end === -1) {
            // Can't parse, just push rest
            result.push(input.substring(i));
            break;
        }

        // Push the value
        result.push(input.substring(i, end + 1));
        i = end + 1;

        // Skip whitespace after value
        const wsStart = i;
        while (i < len && /\s/.test(input[i])) i++;

        if (i >= len) {
            // End of input
            result.push(input.substring(wsStart, i));
            break;
        }

        // Check if next char is already a comma
        if (input[i] === ',') {
            result.push(input.substring(wsStart, i + 1));
            i++;
            continue;
        }

        // Check if next char starts a new JSON value
        const nextCh = input[i];
        if (nextCh === '{' || nextCh === '[' || nextCh === '"' ||
            nextCh === '-' || (nextCh >= '0' && nextCh <= '9') ||
            input.startsWith('true', i) || input.startsWith('false', i) || input.startsWith('null', i)) {
            // Missing comma — insert one
            result.push(input.substring(wsStart));
            // Find the whitespace portion and inject comma
            const ws = input.substring(wsStart, i);
            result.length--; // remove last push
            result.push(',');
            result.push(ws || ' ');
            continue;
        }

        // Unknown char, push and continue
        result.push(input.substring(wsStart, i + 1));
        i++;
    }

    return result.join('');
}

/**
 * Try to extract embedded JSON from a string that may have a prefix.
 * e.g. "betastore yanıtı: OK - {\"d\":{...}}" → { prefix, json }
 */
function extractEmbeddedJson(str: string): { prefix: string; json: unknown } | null {
    // Find the first { or [ that could start a JSON value
    const braceIdx = str.indexOf('{');
    const bracketIdx = str.indexOf('[');
    let startIdx = -1;

    if (braceIdx === -1 && bracketIdx === -1) return null;
    if (braceIdx === -1) startIdx = bracketIdx;
    else if (bracketIdx === -1) startIdx = braceIdx;
    else startIdx = Math.min(braceIdx, bracketIdx);

    // Only consider if there's a prefix (otherwise the normal path handles it)
    if (startIdx === 0) return null;

    const candidate = str.substring(startIdx).trim();
    if ((candidate.startsWith('{') && candidate.endsWith('}')) ||
        (candidate.startsWith('[') && candidate.endsWith(']'))) {
        try {
            const parsed = JSON.parse(candidate);
            return { prefix: str.substring(0, startIdx).trim(), json: parsed };
        } catch {
            // Not valid JSON
        }
    }
    return null;
}

/**
 * Recursively walk a parsed JSON value and expand any string values
 * that are themselves valid JSON into parsed objects.
 */
export function expandJsonStrings(value: unknown): unknown {
    if (typeof value === 'string') {
        const trimmed = value.trim();
        if (parseJwt(trimmed)) {
            return value;
        }

        // Only JSON-looking text is expanded; otherwise the repair chain turns
        // "264edc40-..." into [264, "edc40-..."] and "123" into a number
        const parsed = /^[{["]/.test(trimmed) ? tryParseJsonLikeString(trimmed) : null;
        if (parsed !== null && parsed !== value) {
            return expandJsonStrings(parsed);
        }

        // Try to extract embedded JSON from a string with prefix text
        // e.g. "betastore yanıtı: OK - {\"d\":{...}}"
        const embedded = extractEmbeddedJson(trimmed);
        if (embedded) {
            return expandJsonStrings(embedded.json);
        }

        return value;
    }

    if (Array.isArray(value)) {
        return value.map(item => expandJsonStrings(item));
    }

    if (value !== null && typeof value === 'object') {
        const result: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
            result[key] = expandJsonStrings(val);
        }
        return result;
    }

    return value;
}

/**
 * Recursively remove null values from a parsed JSON structure.
 */
export function removeNulls(value: unknown): unknown {
    if (value === null) return undefined;

    if (Array.isArray(value)) {
        return value.filter(item => item !== null).map(item => removeNulls(item));
    }

    if (typeof value === 'object' && value !== null) {
        const result: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
            if (val !== null) {
                result[key] = removeNulls(val);
            }
        }
        return result;
    }

    return value;
}

/**
 * Check if a string looks like a default/empty date.
 */
function isDefaultDate(value: string): boolean {
    const defaultDatePatterns = [
        /^0001-01-01/,
        /^1970-01-01T00:00:00/,
        /^01\.01\.0001/,
        /^01\/01\/0001/,
        /^0001\/01\/01/,
    ];
    return defaultDatePatterns.some(p => p.test(value.trim()));
}

/**
 * Recursively remove default/empty date values.
 */
export function removeDefaultDates(value: unknown): unknown {
    if (typeof value === 'string' && isDefaultDate(value)) {
        return undefined;
    }

    if (Array.isArray(value)) {
        return value
            .filter(item => !(typeof item === 'string' && isDefaultDate(item)))
            .map(item => removeDefaultDates(item));
    }

    if (value !== null && typeof value === 'object') {
        const result: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
            if (!(typeof val === 'string' && isDefaultDate(val))) {
                result[key] = removeDefaultDates(val);
            }
        }
        return result;
    }

    return value;
}

/**
 * Recursively remove zero numeric values.
 */
export function removeZeros(value: unknown): unknown {
    if (Array.isArray(value)) {
        return value
            .filter(item => item !== 0)
            .map(item => removeZeros(item));
    }

    if (value !== null && typeof value === 'object') {
        const result: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
            if (val !== 0) {
                result[key] = removeZeros(val);
            }
        }
        return result;
    }

    return value;
}

/**
 * Recursively remove empty array values (arrays with length 0).
 */
export function removeEmptyArrays(value: unknown): unknown {
    if (Array.isArray(value)) {
        if (value.length === 0) return undefined;
        return value.map(item => removeEmptyArrays(item));
    }

    if (value !== null && typeof value === 'object') {
        const result: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
            if (Array.isArray(val) && val.length === 0) continue;
            result[key] = removeEmptyArrays(val);
        }
        return result;
    }

    return value;
}

/**
 * Recursively trims leading and trailing whitespace from string values.
 */
export function trimStrings(value: unknown): unknown {
    if (typeof value === 'string') {
        return value.trim();
    }

    if (Array.isArray(value)) {
        return value.map(item => trimStrings(item));
    }

    if (value !== null && typeof value === 'object') {
        const result: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
            result[key] = trimStrings(val);
        }
        return result;
    }

    return value;
}

/**
 * Apply all enabled filters to a parsed JSON value.
 */
/**
 * Recursively convert .NET-style date strings like /Date(1234567890)/ to ISO date strings.
 */
export function convertDotNetDates(value: unknown): unknown {
    if (typeof value === 'string') {
        const dotNetPattern = /^[/\\]*Date\((\d+)([+-]\d{4})?\)[/\\]*$/;
        const match = value.match(dotNetPattern);
        if (match) {
            const timestamp = parseInt(match[1], 10);
            const date = new Date(timestamp);
            return date.toISOString().replace('T', ' ').replace('Z', '');
        }
        return value;
    }

    if (Array.isArray(value)) {
        return value.map(item => convertDotNetDates(item));
    }

    if (value !== null && typeof value === 'object') {
        const result: Record<string, unknown> = {};
        for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
            result[key] = convertDotNetDates(val);
        }
        return result;
    }

    return value;
}

function applyFilters(value: unknown, options: FormatOptions): unknown {
    let result = value;
    if (options.ignoreNull) result = removeNulls(result);
    if (options.ignoreDefaultDates) result = removeDefaultDates(result);
    if (options.ignoreZeros) result = removeZeros(result);
    if (options.ignoreEmptyArrays) result = removeEmptyArrays(result);
    if (options.convertDotNetDates) result = convertDotNetDates(result);
    if (options.trim) result = trimStrings(result);
    return result;
}

export interface PartialFormatResult {
    result: string;
    isPartial: boolean;
}

/**
 * Attempt to format as much valid JSON as possible from the beginning of the input.
 * If the full input is valid JSON, formats it normally.
 * If only a prefix is valid, formats that prefix and appends the broken remainder.
 */
export function partialFormatJson(input: string, indent: number = 2, options: FormatOptions = {}): PartialFormatResult {
    // First, try full parse
    try {
        const parsed = JSON.parse(input);
        const expanded = expandJsonStrings(parsed);
        const filtered = applyFilters(expanded, options);
        return { result: JSON.stringify(filtered, null, indent), isPartial: false };
    } catch {
        // Continue to partial formatting
    }

    const trimmed = input.trim();
    if (!trimmed) {
        return { result: input, isPartial: false };
    }

    return { result: formatResilient(repairJsonLikeInput(stripTrailingJunk(trimmed)), indent, options), isPartial: true };
}

interface ResilientFrame {
    type: 'root' | 'object' | 'array';
    count: number;
}

const STRUCTURAL_CHARS = ',{}[]"';

/**
 * Formats broken JSON without giving up at the first error: every value that parses on its own
 * is formatted normally (with filters and JSON-in-JSON expansion); broken parts are emitted
 * as-is and formatting resumes right after them. Missing brackets and commas are never invented,
 * so the place where the data broke stays visible.
 *
 * Resynchronisation: a `"key":` seen inside an array means the closers of the enclosing object
 * were lost (typical for log viewers that elide the middle of long values with "…"), so the
 * formatter continues in the nearest enclosing object.
 */
function formatResilient(input: string, indent: number, options: FormatOptions): string {
    const unit = ' '.repeat(indent);
    const newline = unit ? '\n' : '';
    const separator = unit ? ': ' : ':';
    const len = input.length;
    const stack: ResilientFrame[] = [{ type: 'root', count: 0 }];
    let out = '';
    let pos = 0;
    let sawComma = false;
    let sawContainer = false;

    const top = () => stack[stack.length - 1];
    const itemPad = () => unit.repeat(stack.length - 1);

    const skipWhitespace = () => {
        while (pos < len && /\s/.test(input[pos])) pos++;
    };

    const emitItem = (text: string) => {
        const frame = top();
        if (frame.count > 0 && sawComma) out += ',';
        if (out) out += newline;
        out += itemPad() + text;
        frame.count++;
        sawComma = false;
    };

    const render = (value: unknown) => {
        if (value !== null && typeof value === 'object') sawContainer = true;
        return JSON.stringify(value, null, indent).split('\n').join('\n' + itemPad());
    };

    const closeTop = (closeChar: string) => {
        const frame = stack.pop()!;
        out += (frame.count > 0 ? newline + itemPad() : '') + closeChar;
        sawComma = false;
    };

    const filterValue = (key: string | null, value: unknown): { keep: boolean; value: unknown } => {
        const expanded = expandJsonStrings(value);
        if (key === null) {
            const filtered = applyFilters([expanded], options) as unknown[];
            return filtered.length === 0 || filtered[0] === undefined
                ? { keep: false, value: undefined }
                : { keep: true, value: filtered[0] };
        }

        const wrapper = Object.defineProperty({}, key, {
            value: expanded, enumerable: true, writable: true, configurable: true,
        });
        const filtered = applyFilters(wrapper, options) as Record<string, unknown>;
        return Object.hasOwn(filtered, key) && filtered[key] !== undefined
            ? { keep: true, value: filtered[key] }
            : { keep: false, value: undefined };
    };

    // key: decoded key used for filtering; keyText: how the key is printed
    const readValueItem = (key: string | null, keyText: string | null) => {
        const prefix = keyText === null ? '' : keyText + separator;
        const ch = input[pos];
        const end = findJsonValueEnd(input, pos);

        if (end !== -1) {
            let value: unknown;
            let isValid = true;
            try {
                value = JSON.parse(input.slice(pos, end + 1));
            } catch {
                isValid = false;
            }

            if (isValid) {
                pos = end + 1;
                const filtered = filterValue(key, value);
                if (filtered.keep) emitItem(prefix + render(filtered.value));
                return;
            }
        }

        if (ch === '"' && end === -1) {
            // A string cut off by the end of input keeps its visible part
            emitItem(prefix + JSON.stringify(decodeTruncatedString(input.slice(pos + 1))));
            pos = len;
            return;
        }

        if (ch === '{' || ch === '[') {
            emitItem(prefix + ch);
            stack.push({ type: ch === '{' ? 'object' : 'array', count: 0 });
            sawContainer = true;
            pos++;
            return;
        }

        // Junk: keep it verbatim up to the next structural character
        let junkEnd = ch === '"' && end !== -1 ? end + 1 : pos;
        while (junkEnd < len && !STRUCTURAL_CHARS.includes(input[junkEnd])) junkEnd++;
        if (junkEnd === pos) junkEnd++;
        // Text glued to a quote is the tail of a cut string: that quote closes it, it does not
        // open a new string — treating it as an opener would flip every following string
        if (input[junkEnd] === '"' && junkEnd > pos && !/\s/.test(input[junkEnd - 1])) junkEnd++;
        emitItem(prefix + input.slice(pos, junkEnd).trim());
        pos = junkEnd;
    };

    while (true) {
        skipWhitespace();
        if (pos >= len) break;
        const ch = input[pos];

        if (ch === ',') {
            sawComma = true;
            pos++;
            continue;
        }

        if (ch === '}' || ch === ']') {
            const wanted = ch === '}' ? 'object' : 'array';
            let index = stack.length - 1;
            while (index > 0 && stack[index].type !== wanted) index--;
            if (index === 0) {
                emitItem(ch); // closer without an opener
            } else {
                stack.length = index + 1; // containers whose closers were lost
                closeTop(ch);
            }
            pos++;
            continue;
        }

        if (ch === '"') {
            const keyEnd = findStringEnd(input, pos);
            if (keyEnd !== -1) {
                let colon = keyEnd + 1;
                while (colon < len && /\s/.test(input[colon])) colon++;
                if (input[colon] === ':') {
                    const rawKey = input.slice(pos, keyEnd + 1);
                    let key: string | null = null;
                    try {
                        key = JSON.parse(rawKey);
                    } catch {
                        // keep the raw key, skip filtering
                    }

                    if (top().type !== 'object') {
                        let index = stack.length - 1;
                        while (index > 0 && stack[index].type !== 'object') index--;
                        if (index > 0) stack.length = index + 1;
                    }

                    const keyText = key === null ? rawKey : JSON.stringify(key);
                    pos = colon + 1;
                    skipWhitespace();
                    if (pos >= len) {
                        emitItem(keyText + ':');
                        break;
                    }
                    readValueItem(key, keyText);
                    continue;
                }
            }
        }

        readValueItem(null, null);
    }

    if (!sawContainer) {
        throw new Error('Invalid JSON');
    }

    return out;
}

function decodeTruncatedString(raw: string): string {
    // Drop an escape sequence the cut left incomplete
    for (let drop = 0; drop <= 6 && drop <= raw.length; drop++) {
        try {
            return JSON.parse('"' + raw.slice(0, raw.length - drop) + '"');
        } catch {
            // try a shorter tail
        }
    }
    return raw;
}

/**
 * Find the end index of a JSON value starting at position `start`.
 * Returns the index of the last character of the value, or -1 if invalid.
 * Handles: objects, arrays, strings, numbers, booleans, null.
 */
function findJsonValueEnd(str: string, start: number): number {
    if (start >= str.length) return -1;
    const ch = str[start];

    if (ch === '{' || ch === '[') {
        return findMatchingBracket(str, start, ch === '{' ? '}' : ']');
    }
    if (ch === '"') {
        return findStringEnd(str, start);
    }
    // true, false, null
    if (str.startsWith('true', start)) return start + 3;
    if (str.startsWith('false', start)) return start + 4;
    if (str.startsWith('null', start)) return start + 3;

    // number
    if (ch === '-' || (ch >= '0' && ch <= '9')) {
        return findNumberEnd(str, start);
    }

    return -1;
}

/**
 * Find the matching closing bracket/brace, respecting nesting and string literals.
 */
function findMatchingBracket(str: string, start: number, closeChar: string): number {
    let depth = 0;
    let i = start;
    const len = str.length;

    while (i < len) {
        const ch = str[i];
        if (ch === '"') {
            const end = findStringEnd(str, i);
            if (end === -1) return -1;
            i = end + 1;
            continue;
        }
        if (ch === str[start]) {
            depth++;
        } else if (ch === closeChar) {
            depth--;
            if (depth === 0) return i;
        }
        i++;
    }
    return -1; // Unmatched
}

/**
 * Find the end of a JSON string literal (the closing quote index).
 */
function findStringEnd(str: string, start: number): number {
    let i = start + 1; // skip opening quote
    const len = str.length;

    while (i < len) {
        const ch = str[i];
        if (ch === '\\') {
            i += 2; // skip escaped character
            continue;
        }
        if (ch === '"') {
            return i;
        }
        i++;
    }
    return -1; // Unterminated string
}

/**
 * Find the end of a JSON number.
 */
function findNumberEnd(str: string, start: number): number {
    let i = start;
    const len = str.length;

    if (i < len && str[i] === '-') i++;
    if (i >= len || str[i] < '0' || str[i] > '9') return -1;
    while (i < len && str[i] >= '0' && str[i] <= '9') i++;
    if (i < len && str[i] === '.') {
        i++;
        if (i >= len || str[i] < '0' || str[i] > '9') return -1;
        while (i < len && str[i] >= '0' && str[i] <= '9') i++;
    }
    if (i < len && (str[i] === 'e' || str[i] === 'E')) {
        i++;
        if (i < len && (str[i] === '+' || str[i] === '-')) i++;
        if (i >= len || str[i] < '0' || str[i] > '9') return -1;
        while (i < len && str[i] >= '0' && str[i] <= '9') i++;
    }
    return i - 1;
}

/**
 * Minify JSON string (remove all whitespace)
 */
export function minifyJson(input: string): string {
    const candidates = buildParseCandidates(input);
    for (const candidate of candidates) {
        try {
            const parsed = JSON.parse(candidate);
            return JSON.stringify(parsed);
        } catch {
            // try next candidate
        }
    }
    throw new Error('Invalid JSON');
}

/**
 * Validate JSON string and return detailed result
 */
export function validateJson(input: string): JsonValidationResult {
    if (!input.trim()) {
        return { valid: true };
    }

    try {
        JSON.parse(input);
        return { valid: true };
    } catch (e) {
        if (parseJwt(input)) {
            return { valid: true };
        }

        const error = e as SyntaxError;
        const match = error.message.match(/at position (\d+)/);
        const position = match ? parseInt(match[1], 10) : undefined;

        let line: number | undefined;
        let column: number | undefined;

        if (position !== undefined) {
            const lines = input.substring(0, position).split('\n');
            line = lines.length;
            column = lines[lines.length - 1].length + 1;
        }

        return {
            valid: false,
            error: error.message,
            line,
            column
        };
    }
}

/**
 * Parse JSON string safely
 */
export function parseJson(input: string): object | null {
    try {
        return JSON.parse(input);
    } catch {
        const jwtParsed = parseJwt(input);
        if (jwtParsed) {
            return jwtParsed as unknown as object;
        }
        return null;
    }
}

/**
 * Check if string is valid JSON
 */
export function isValidJson(input: string): boolean {
    return validateJson(input).valid;
}
