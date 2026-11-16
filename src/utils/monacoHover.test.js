import test from 'node:test';
import assert from 'node:assert/strict';
import { fitContentHoverToEditor, hoverSpaceInEditor } from './monacoHover.ts';

class FakeDimension {
  constructor(width, height) { this.width = width; this.height = height; }
}

// Monaco 0.55 ContentHoverWidget'in yamanin dokundugu yuzeyi
function createFakeEditor({ lineTop, lineHeight = 20, editorHeight = 600, monacoMaxHeight = 250 }) {
  const calls = [];
  const widget = {
    _editor: {
      getScrolledVisiblePosition: () => ({ top: lineTop, left: 0, height: lineHeight }),
      getLayoutInfo: () => ({ height: editorHeight, width: 800 }),
    },
    _renderedHover: { showAtPosition: { lineNumber: 1, column: 1 } },
    _resizableNode: { maxSize: new FakeDimension(750, monacoMaxHeight) },
    _availableVerticalSpaceAbove: () => 9999,
    _availableVerticalSpaceBelow: () => 9999,
    _updateMaxDimensions() {
      this._resizableNode.maxSize = new FakeDimension(750, monacoMaxHeight);
      calls.push(['original']);
    },
    _setHoverWidgetMaxDimensions(width, height) { calls.push(['setMax', width, height]); },
  };
  const controller = { _getOrCreateContentWidget: () => ({ _contentHoverWidget: widget }) };
  const editor = { getContribution: (id) => (id === 'editor.contrib.contentHover' ? controller : null) };
  return { editor, widget, calls };
}

test('hoverSpaceInEditor satirin ustunde ve altinda kalan editor alanini verir', () => {
  assert.deepEqual(hoverSpaceInEditor(300, 20, 600), { above: 292, below: 272 });
  assert.deepEqual(hoverSpaceInEditor(2, 20, 600), { above: 0, below: 570 });
});

test('fitContentHoverToEditor kullanilabilir alani pencereye degil editor sinirlarina gore hesaplatir', () => {
  const { editor, widget } = createFakeEditor({ lineTop: 400 });
  assert.equal(fitContentHoverToEditor(editor), true);
  const position = widget._renderedHover.showAtPosition;
  assert.equal(widget._availableVerticalSpaceAbove(position), 392);
  assert.equal(widget._availableVerticalSpaceBelow(position), 172);
});

test('fitContentHoverToEditor 250px sinirini genis taraftaki alana kadar acar', () => {
  const { editor, widget, calls } = createFakeEditor({ lineTop: 400 });
  fitContentHoverToEditor(editor);
  widget._updateMaxDimensions();
  assert.equal(widget._resizableNode.maxSize.height, 392);
  assert.ok(widget._resizableNode.maxSize instanceof FakeDimension);
  assert.deepEqual(calls, [['original'], ['setMax', 750, 392]]);
});

test('fitContentHoverToEditor Monaco sinirini asla dusurmez', () => {
  // Kucuk editor: iki taraf da 250'den az, Monaco'nun degeri korunur
  const { editor, widget, calls } = createFakeEditor({ lineTop: 100, editorHeight: 300 });
  fitContentHoverToEditor(editor);
  widget._updateMaxDimensions();
  assert.equal(widget._resizableNode.maxSize.height, 250);
  assert.deepEqual(calls, [['original']]);
});

test('fitContentHoverToEditor Monaco ic yapisi degismisse hicbir seye dokunmadan false doner', () => {
  assert.equal(fitContentHoverToEditor({ getContribution: () => null }), false);
  assert.equal(fitContentHoverToEditor({ getContribution: () => { throw new Error('yok'); } }), false);
  const { editor, widget } = createFakeEditor({ lineTop: 400 });
  delete widget._setHoverWidgetMaxDimensions;
  const original = widget._updateMaxDimensions;
  assert.equal(fitContentHoverToEditor(editor), false);
  assert.equal(widget._updateMaxDimensions, original);
});
