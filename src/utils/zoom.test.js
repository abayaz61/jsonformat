import test from 'node:test';
import assert from 'node:assert/strict';
import { ZOOM_MAX, ZOOM_MIN, accumulateWheelSteps, counterZoomStyle, isZoomResetShortcut, scaledEditorChrome, scaledFontSize, stepZoom, zoomPx, zoomScale } from './zoom.ts';

test('accumulateWheelSteps fare tekerleginin bir centigini tek adima cevirir', () => {
  // Chrome/Edge: bir centik = deltaY 100, deltaMode 0 (piksel)
  assert.deepEqual(accumulateWheelSteps(0, -100, 0), { steps: 1, accumulated: 0 });
  assert.deepEqual(accumulateWheelSteps(0, 100, 0), { steps: -1, accumulated: 0 });
});

test('accumulateWheelSteps Firefox satir modundaki centigi da tek adim sayar', () => {
  // Firefox: bir centik = deltaY 3, deltaMode 1 (satir)
  assert.deepEqual(accumulateWheelSteps(0, -3, 1), { steps: 1, accumulated: 0 });
});

test('accumulateWheelSteps trackpad pinch kucuk deltalarini esik asilana kadar biriktirir', () => {
  let state = { steps: 0, accumulated: 0 };
  const steps = [];
  for (let i = 0; i < 10; i++) {
    state = accumulateWheelSteps(state.accumulated, -8, 0);
    steps.push(state.steps);
  }
  // 10 x 8px = 80px: her olay icin adim atilsaydi zoom 10 kademe ziplardi
  assert.equal(steps.reduce((a, b) => a + b, 0), 1);
});

test('stepZoom 10 luk kademelerle ilerler ve sinirlarda durur', () => {
  assert.equal(stepZoom(100, 1), 110);
  assert.equal(stepZoom(100, -1), 90);
  assert.equal(stepZoom(ZOOM_MAX, 1), ZOOM_MAX);
  assert.equal(stepZoom(ZOOM_MIN, -1), ZOOM_MIN);
});

test('stepZoom kademe disi kayitli degeri en yakin kademeye oturtur', () => {
  assert.equal(stepZoom(104, 1), 110);
  assert.equal(stepZoom(1000, 0), ZOOM_MAX);
  assert.equal(stepZoom(Number.NaN, 0), 100);
});

test('zoomScale page.tsx deki scale ile ayni orani verir, gecersiz degerde 1 doner', () => {
  assert.equal(zoomScale(150), 1.5);
  assert.equal(zoomScale(70), 0.7);
  assert.equal(zoomScale(0), 1);
  assert.equal(zoomScale(Number.NaN), 1);
});

test('counterZoomStyle dis olcegi tam olarak geri alir', () => {
  for (const level of [50, 70, 100, 150, 200]) {
    const style = counterZoomStyle(level);
    const inverse = Number(style.transform.match(/scale\(([\d.]+)\)/)[1]);
    // Dis transform (level/100) ile ic transform carpimi 1 olmali: Monaco olceksiz koordinat gorur
    assert.ok(Math.abs(inverse * zoomScale(level) - 1) < 1e-9, `level ${level}`);
    // Ic kutu olcek kadar buyuk olmali ki kuculunce dis kutuyu tam doldursun
    assert.equal(style.width, `${zoomScale(level) * 100}%`);
    assert.equal(style.height, `${zoomScale(level) * 100}%`);
  }
});

test('scaledFontSize Monaco yazi boyutunu zoom oraninda buyutur', () => {
  assert.equal(scaledFontSize(14, 100), 14);
  assert.equal(scaledFontSize(14, 150), 21);
  assert.equal(scaledFontSize(13, 70), 9.1);
});

test('zoomPx piksel olculerini zoom oraninda tam sayiya yuvarlar', () => {
  assert.equal(zoomPx(16, 100), 16);
  assert.equal(zoomPx(16, 150), 24);
  assert.equal(zoomPx(14, 70), 10);
});

test('scaledEditorChrome bosluk, dekorasyon ve scrollbar olculerini birlikte olcekler', () => {
  assert.deepEqual(scaledEditorChrome(150, 16), {
    padding: { top: 24, bottom: 24 },
    lineDecorationsWidth: 15,
    scrollbar: { verticalScrollbarSize: 21, horizontalScrollbarSize: 18 },
  });
  // 100'de Monaco varsayilanlari (14/12/10) aynen korunur
  assert.deepEqual(scaledEditorChrome(100, 12, 8), {
    padding: { top: 12, bottom: 12 },
    lineDecorationsWidth: 8,
    scrollbar: { verticalScrollbarSize: 14, horizontalScrollbarSize: 12 },
  });
});

test('isZoomResetShortcut Ctrl+0 (ust sira ve numpad) ile macOS Cmd+0 i tanir', () => {
  const key = (k) => ({ ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...k });
  assert.equal(isZoomResetShortcut(key({ key: '0', ctrlKey: true })), true);
  assert.equal(isZoomResetShortcut(key({ key: '0', ctrlKey: true, code: 'Numpad0' })), true);
  assert.equal(isZoomResetShortcut(key({ key: '0', metaKey: true })), true);
});

test('isZoomResetShortcut baska kombinasyonlari yakalamaz', () => {
  const key = (k) => ({ ctrlKey: false, metaKey: false, shiftKey: false, altKey: false, ...k });
  assert.equal(isZoomResetShortcut(key({ key: '0' })), false);
  assert.equal(isZoomResetShortcut(key({ key: '1', ctrlKey: true })), false);
  // Ctrl+Shift+0 / AltGr (Ctrl+Alt) kombinasyonlari baska amaclarla kullanilabilir
  assert.equal(isZoomResetShortcut(key({ key: '0', ctrlKey: true, shiftKey: true })), false);
  assert.equal(isZoomResetShortcut(key({ key: '0', ctrlKey: true, altKey: true })), false);
});
