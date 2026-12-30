import assert from 'node:assert/strict';
import test from 'node:test';
import {
  chunkSignatureRows,
  MAX_SIGNATURES_PER_ROW,
  resolveBorderlessSignatureColumnGeometry,
} from './pdf-layout';

test('chunkSignatureRows enforces maximum 3 signers per row', () => {
  assert.equal(MAX_SIGNATURES_PER_ROW, 3);
  assert.deepEqual(chunkSignatureRows(['A']), [['A']]);
  assert.deepEqual(chunkSignatureRows(['A', 'B']), [['A', 'B']]);
  assert.deepEqual(chunkSignatureRows(['A', 'B', 'C']), [['A', 'B', 'C']]);
  assert.deepEqual(chunkSignatureRows(['A', 'B', 'C', 'D']), [['A', 'B', 'C'], ['D']]);
  assert.deepEqual(chunkSignatureRows(['A', 'B', 'C', 'D', 'E']), [
    ['A', 'B', 'C'],
    ['D', 'E'],
  ]);
  assert.deepEqual(chunkSignatureRows(['A', 'B', 'C', 'D', 'E', 'F']), [
    ['A', 'B', 'C'],
    ['D', 'E', 'F'],
  ]);
});

test('borderless 2-column geometry aligns flush with left/right margins and centers equally', () => {
  const left0 = resolveBorderlessSignatureColumnGeometry({
    leftX: 20,
    rightX: 190,
    colCount: 2,
    colIndex: 0,
    alignment: 'left',
  });
  const left1 = resolveBorderlessSignatureColumnGeometry({
    leftX: 20,
    rightX: 190,
    colCount: 2,
    colIndex: 1,
    alignment: 'left',
  });
  assert.equal(left0.colW, 85);
  assert.equal(left1.colW, 85);
  assert.equal(left0.anchorX, 20);
  assert.equal(left1.anchorX, 105);

  const center0 = resolveBorderlessSignatureColumnGeometry({
    leftX: 20,
    rightX: 190,
    colCount: 2,
    colIndex: 0,
    alignment: 'center',
  });
  const center1 = resolveBorderlessSignatureColumnGeometry({
    leftX: 20,
    rightX: 190,
    colCount: 2,
    colIndex: 1,
    alignment: 'center',
  });
  assert.equal(center0.anchorX, 62.5);
  assert.equal(center1.anchorX, 147.5);

  const right0 = resolveBorderlessSignatureColumnGeometry({
    leftX: 20,
    rightX: 190,
    colCount: 2,
    colIndex: 0,
    alignment: 'right',
  });
  const right1 = resolveBorderlessSignatureColumnGeometry({
    leftX: 20,
    rightX: 190,
    colCount: 2,
    colIndex: 1,
    alignment: 'right',
  });
  assert.equal(right0.anchorX, 105);
  assert.equal(right1.anchorX, 190);
});

test('borderless 3-column geometry divides width equally with flush outer edges', () => {
  const colsLeft = [0, 1, 2].map((colIndex) =>
    resolveBorderlessSignatureColumnGeometry({
      leftX: 20,
      rightX: 200,
      colCount: 3,
      colIndex,
      alignment: 'left',
    }),
  );
  assert.deepEqual(
    colsLeft.map((c) => c.colW),
    [60, 60, 60],
  );
  assert.deepEqual(
    colsLeft.map((c) => c.anchorX),
    [20, 80, 140],
  );

  const colsCenter = [0, 1, 2].map((colIndex) =>
    resolveBorderlessSignatureColumnGeometry({
      leftX: 20,
      rightX: 200,
      colCount: 3,
      colIndex,
      alignment: 'center',
    }),
  );
  assert.deepEqual(
    colsCenter.map((c) => c.anchorX),
    [50, 110, 170],
  );

  const colsRight = [0, 1, 2].map((colIndex) =>
    resolveBorderlessSignatureColumnGeometry({
      leftX: 20,
      rightX: 200,
      colCount: 3,
      colIndex,
      alignment: 'right',
    }),
  );
  assert.deepEqual(
    colsRight.map((c) => c.anchorX),
    [80, 140, 200],
  );
});
