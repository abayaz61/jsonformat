import test from 'node:test';
import assert from 'node:assert/strict';

import { formatJson, validateJson, minifyJson, partialFormatJson } from './jsonOperations.ts';

test('array disindaki obje listesi, sondaki virgulu ve ciplak Error degerini otomatik onarir', () => {
  const input = `{"status":Error,"id":1}
{"status":"Ok","id":2},`;

  const result = formatJson(input, 2);

  assert.equal(result, JSON.stringify([
    { status: 'Error', id: 1 },
    { status: 'Ok', id: 2 },
  ], null, 2));
});

test('json string icindeki escape edilmis log kayitlarini da formatlar', () => {
  const input = '"{\\"Date\\":\\"2026-07-14 17:59:45,597\\",\\"Level\\":Error,\\"RequestID\\":\\"(null)\\"},\\r\\n{\\"Date\\":\\"2026-07-14 17:59:49,999\\",\\"Level\\":Error,\\"RequestID\\":\\"(null)\\"},\\r\\n"';

  const result = formatJson(input, 2);

  assert.equal(result, JSON.stringify([
    { Date: '2026-07-14 17:59:45,597', Level: 'Error', RequestID: '(null)' },
    { Date: '2026-07-14 17:59:49,999', Level: 'Error', RequestID: '(null)' },
  ], null, 2));
});

test('trim secenegi acikken tum string degerlerin bosluklarini temizler', () => {
  const input = '{"name":"  Alice  ","nested":{"value":"  test  "},"items":["  a  ","b  "],"count":5}';

  const result = formatJson(input, 2, { trim: true });

  assert.equal(result, JSON.stringify({
    name: 'Alice',
    nested: { value: 'test' },
    items: ['a', 'b'],
    count: 5,
  }, null, 2));
});

test('gecerli jwt token yapistirildiginda formatJson header, payload ve signature iceren json uretir', () => {
  const sampleJwt = 'eyJraWQiOiI1UkZPU2lOSVVtIiwiYWxnIjoiUlMyNTYifQ.eyJpc3MiOiJodHRwczovL2FwcGxlaWQuYXBwbGUuY29tIiwiYXVkIjoiY29tLm1hdHJpa3NkYXRhLklReCIsImV4cCI6MTc4NDgyMDI0OSwiaWF0IjoxNzg0NzMzODQ5LCJzdWIiOiIwMDA4MTIuNzdhMWE2ZTIyZTY1NDM2M2I3OTMwNDY5YTc3YzNlNzIuMTE1NyIsImNfaGFzaCI6ImJJN0g1WDFjRmdrMDAtMkJHQ1I1yUEiLCJlbWFpbCI6ImFiYXlhejYxQGdtYWlsLmNvbSIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlLCJhdXRoX3RpbWUiOjE3ODQ3MzM4NDksIm5vbmNlX3N1cHBvcnRlZCI6dHJ1ZSwicmVhbF91c2VyX3N0YXR1cyI6Mn0.YaDEHPloSs9Bby7H-PI335qYs0QX73OuKhopr-JRXxwQ__Hi7AVwTCYj9zwtrJRm-HKA5UD3bcFHaoEnlJUh1T9KVB5ypTNmfvW4xbtgTGXxdH0UFD8Lq7-35xAEt4sF9eNj1gfRRMmGqCb2mV9W6hjBYez2vznrEWTD0XlWafOMMCiuKB1Co4a6Tn6UbvqKL7YHJ2WmmwDBH4m431u3QnARCv5xJ8JQ61Oxxh8LfxIoSYA5kfDtsmHsJgUKCr4IIYoXJ2qJVkEeedMPGNlDp_NNADSnyXcE0Dfcras0A4oZ1HYu_RsT4863zBioD1O1SV81xCzZLHtYbdI2bHdpCg';

  const formatted = formatJson(sampleJwt, 2);
  const validation = validateJson(sampleJwt);
  const minified = minifyJson(sampleJwt);

  assert.equal(validation.valid, true);
  assert.ok(formatted.includes('"kid": "5RFOSiNIUm"'));
  assert.ok(formatted.includes('"email": "abayaz61@gmail.com"'));
  assert.ok(formatted.includes('"signature": "YaDEHPlo'));
  assert.ok(formatted.includes('"raw": "eyJraWQi'));
  assert.ok(minified.includes('{"header":{"kid":"5RFOSiNIUm"'));
});

test('json icinde jwt alani varken formatJson orijinal json yapisini korur', () => {
  const sampleToken = [
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9',
    'eyJpc3MiOiJJUVgiLCJleHAiOjE3ODU1MTc0NjUsImlhdCI6MTc4NTQ5OTQ2NSwibmJmIjoxNzg1NDk5NDM1LCJpZCI6ImQ4Yzg0ODFlNjhhZjRjMzg5ZjJlZjhiNzI2Mzc2ZDgwIiwic3ViIjoiNzcwODA5IiwiY2xpIjoiTSIsImN1c3RvbWVyTm8iOiI1QjUwMkZEQy1DOTY2LTQyQ0QtOEUzNi0yMzk4QTc5ODUzMEQiLCJoYXJkd2FyZUlkIjoiMWFjNWU4ODZkZDhkN2RmOWMyRnRjM1Z1WjFOTkxWTTVNakZDIn0',
    'signature',
  ].join('.');
  const input = JSON.stringify({
    appInfo: { appTitle: 'Matriks Test' },
    MarketDataToken: sampleToken,
  });

  const formatted = formatJson(input, 2);
  const parsed = JSON.parse(formatted);

  assert.equal(parsed.appInfo.appTitle, 'Matriks Test');
  assert.equal(parsed.MarketDataToken, sampleToken);
  assert.equal('header' in parsed, false);
});

test('log goruntuleyicisinin … ile kestigi json, bozuk yer oldugu gibi kalir ve devami formatlanmaya devam eder', () => {
  const input = '{"success":true,"result":[{"id":"264e","contents":[{"language":"Turkish","filePaths":["https://cdn.matriksdata.… Subscription Agreement","contentType":"application/pdf"}]},{"id":"d7cf","ok":[1]}]}';

  const { result, isPartial } = partialFormatJson(input, 2);

  assert.equal(isPartial, true);
  assert.equal(result, [
    '{',
    '  "success": true,',
    '  "result": [',
    '    {',
    '      "id": "264e",',
    '      "contents": [',
    '        {',
    '          "language": "Turkish",',
    '          "filePaths": [',
    '            "https://cdn.matriksdata.… Subscription Agreement",',
    '          "contentType": "application/pdf"',
    '        }',
    '      ]',
    '    },',
    '    {',
    '      "id": "d7cf",',
    '      "ok": [',
    '        1',
    '      ]',
    '    }',
    '  ]',
    '}',
  ].join('\n'));
});

test('sonu kesilmis json, kapanis parantezi uydurulmadan acik kaldigi haliyle formatlanir', () => {
  const input = '{"a":1,"b":[1,2,{"c":"yar';

  const { result, isPartial } = partialFormatJson(input, 2);

  assert.equal(isPartial, true);
  assert.equal(result, [
    '{',
    '  "a": 1,',
    '  "b": [',
    '    1,',
    '    2,',
    '    {',
    '      "c": "yar"',
  ].join('\n'));
});

test('eksik virgul eklenmez, sonrasi formatlanmaya devam eder', () => {
  const input = '{"a":{"b":1,"c":2},"d":[1,2] "e":3}';

  const { result, isPartial } = partialFormatJson(input, 2);

  assert.equal(isPartial, true);
  assert.equal(result, [
    '{',
    '  "a": {',
    '    "b": 1,',
    '    "c": 2',
    '  },',
    '  "d": [',
    '    1,',
    '    2',
    '  ]',
    '  "e": 3',
    '}',
  ].join('\n'));
});

test('degeri gelmeden biten anahtar oldugu gibi birakilir', () => {
  const input = '{"msg":"Yukleniyor…","items":[1,2,3],"x":';

  const { result } = partialFormatJson(input, 2);

  assert.equal(result, [
    '{',
    '  "msg": "Yukleniyor…",',
    '  "items": [',
    '    1,',
    '    2,',
    '    3',
    '  ],',
    '  "x":',
  ].join('\n'));
});

test('bozuk json icinde kalan cop ve fazla kapanis ham birakilir, cevresi formatlanir', () => {
  const input = '{"a":[1,2]]],"b":{"c":1}, @@@ ,"d":2}';

  const { result } = partialFormatJson(input, 2);

  assert.equal(result, [
    '{',
    '  "a": [',
    '    1,',
    '    2',
    '  ]',
    '  ]',
    '  ],',
    '  "b": {',
    '    "c": 1',
    '  },',
    '  @@@,',
    '  "d": 2',
    '}',
  ].join('\n'));
});

test('kendini toparlayan formatlamada filtreler bozuk bolgenin devaminda da uygulanir', () => {
  const input = '{"list":["kesik… metin","n":null,"k":1,"e":[]}';

  const { result } = partialFormatJson(input, 2, { ignoreNull: true, ignoreEmptyArrays: true });

  assert.equal(result, [
    '{',
    '  "list": [',
    '    "kesik… metin",',
    '  "k": 1',
    '}',
  ].join('\n'));
});


test('rakamla baslayan guid ve sayi gorunumlu string degerler formatlanirken degistirilmez', () => {
  const input = '{"agreementGuid":"264edc40-fb6c-497f-948f-417cb9e5f1f4","id":"264e","code":"123","flag":"true"}';

  const result = formatJson(input, 2);

  assert.equal(result, JSON.stringify({
    agreementGuid: '264edc40-fb6c-497f-948f-417cb9e5f1f4',
    id: '264e',
    code: '123',
    flag: 'true',
  }, null, 2));
});

test('kapanis tirnagi kalmis string kuyrugu tirnak fazini kaydirmaz, devami formatlanir', () => {
  const input = '{"filePaths":["https://cdn.matriksdata.…"\n\n Subscription Agreement","contentType":"application/pdf","content":"Açıklama"}';

  const { result } = partialFormatJson(input, 2);

  assert.equal(result, [
    '{',
    '  "filePaths": [',
    '    "https://cdn.matriksdata.…"',
    '    Subscription Agreement",',
    '  "contentType": "application/pdf",',
    '  "content": "Açıklama"',
    '}',
  ].join('\n'));
});
