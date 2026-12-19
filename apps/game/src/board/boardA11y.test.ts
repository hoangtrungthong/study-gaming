import { describe, expect, it } from 'vitest';
import { COLOR } from '../theme/tokens';
import {
  BOARD_TOKENS,
  boardCssVars,
  cellLabel,
  contrastRatio,
  moveAnnouncement,
  pieceNameVi,
  sideNameVi,
  squareNameVi,
} from './boardA11y';
import { boardShape } from './geometry';

const chess = boardShape('chess');
const xiangqi = boardShape('xiangqi');

describe('nhãn đọc màn hình', () => {
  it('tên bên: Trắng / Đen ở cờ vua, Đỏ / Đen ở cờ tướng', () => {
    expect(sideNameVi('chess', 'w')).toBe('trắng');
    expect(sideNameVi('xiangqi', 'w')).toBe('đỏ');
    expect(sideNameVi('xiangqi', 'b')).toBe('đen');
  });

  it('tên quân tiếng Việt kèm bên', () => {
    expect(pieceNameVi('chess', { side: 'w', type: 'n' })).toBe('Mã trắng');
    expect(pieceNameVi('xiangqi', { side: 'w', type: 'c' })).toBe('Pháo đỏ');
    expect(pieceNameVi('xiangqi', { side: 'b', type: 'a' })).toBe('Sĩ đen');
    // Mã lạ (không nên có) vẫn đọc ra được thay vì "undefined"
    expect(pieceNameVi('chess', { side: 'b', type: 'c' })).toBe('c đen');
  });

  it('tên ô: cờ vua theo tên ô, cờ tướng "hàng … cột …" đếm từ 1 phía Đỏ', () => {
    expect(squareNameVi(chess, 'e4')).toBe('e4');
    expect(squareNameVi(xiangqi, 'b2')).toBe('hàng 3 cột 2');
    expect(squareNameVi(xiangqi, 'z2')).toBe('z2');
  });

  it('nhãn ô: trống / quân, kèm trạng thái mà hình vẽ cho biết', () => {
    expect(cellLabel(chess, 'e4', undefined)).toBe('e4, trống');
    expect(cellLabel(chess, 'c3', { side: 'w', type: 'n' })).toBe('c3, Mã trắng');
    expect(cellLabel(xiangqi, 'b2', { side: 'w', type: 'c' })).toBe('hàng 3 cột 2, Pháo đỏ');
    expect(cellLabel(chess, 'c3', { side: 'w', type: 'n' }, { selected: true, lastMove: true })).toBe(
      'c3, Mã trắng, đang chọn, nước vừa đi',
    );
    expect(cellLabel(chess, 'e4', undefined, { target: 'move', highlight: true })).toBe(
      'e4, trống, đi tới được, ô cần chú ý',
    );
    expect(cellLabel(chess, 'e8', { side: 'b', type: 'k' }, { target: 'capture', check: true })).toBe(
      'e8, Vua đen, ăn được, đang bị chiếu',
    );
  });
});

describe('câu báo sau mỗi nước (aria-live)', () => {
  it('bé đi, máy đi, ăn quân, phong cấp, chiếu', () => {
    expect(moveAnnouncement(chess, { by: 'player', piece: { side: 'w', type: 'n' }, to: 'c3' })).toBe(
      'Bạn đi Mã tới c3',
    );
    expect(moveAnnouncement(chess, { by: 'opponent', piece: { side: 'b', type: 'b' }, to: 'f5', check: true })).toBe(
      'Máy đi Tượng tới f5, chiếu',
    );
    expect(
      moveAnnouncement(chess, {
        by: 'player',
        piece: { side: 'w', type: 'p' },
        to: 'e8',
        captured: { side: 'b', type: 'r' },
        promotion: 'q',
      }),
    ).toBe('Bạn đi Tốt tới e8, ăn Xe, phong Hậu');
    expect(moveAnnouncement(xiangqi, { by: 'opponent', piece: { side: 'b', type: 'c' }, to: 'e2' })).toBe(
      'Máy đi Pháo tới hàng 3 cột 5',
    );
  });

  it('mã quân lạ vẫn đọc ra mã', () => {
    expect(
      moveAnnouncement(chess, {
        by: 'player',
        piece: { side: 'w', type: 'a' },
        to: 'a1',
        captured: { side: 'b', type: 'c' },
      }),
    ).toBe('Bạn đi a tới a1, ăn c');
  });
});

describe('màu bàn (design §6.3: dấu ≥ 3:1 với nền ô)', () => {
  const color = (key: keyof typeof BOARD_TOKENS) => COLOR[BOARD_TOKENS[key]];
  const grounds = [color('light'), color('dark'), color('xiangqiBg')];

  it('chấm, vòng, viền đứt, góc tô sáng, đường kẻ đạt 3:1 trên mọi nền ô', () => {
    for (const bg of grounds) {
      expect(contrastRatio(color('mark'), bg), bg).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(color('line'), bg), bg).toBeGreaterThanOrEqual(3);
    }
  });

  it('quân: viền / thân tối của Trắng và Đen đạt 3:1 trên mọi nền ô; chữ Đỏ, chữ Đen đạt 4,5:1 trên đĩa', () => {
    for (const bg of grounds) expect(contrastRatio(color('pieceDark'), bg), bg).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(color('pieceRed'), color('pieceLight'))).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(color('pieceDark'), color('pieceLight'))).toBeGreaterThanOrEqual(4.5);
    // Thân Trắng và viền Đen (cùng màu sáng) tách khỏi thân tối
    expect(contrastRatio(color('pieceLight'), color('pieceDark'))).toBeGreaterThanOrEqual(3);
  });

  it('nền quân đang chọn và răng cưa bị chiếu tách khỏi dấu viền (ink) để hình đọc được', () => {
    expect(contrastRatio(color('selected'), color('mark'))).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(color('check'), color('mark'))).toBeGreaterThanOrEqual(3);
  });

  it('biến CSS --board-* trỏ tới token cùng tên trong tokens.css', () => {
    const vars = boardCssVars();
    expect(vars['--board-light']).toBe('var(--sand)');
    expect(vars['--board-xiangqi-bg']).toBe('var(--sand)');
    expect(vars['--board-piece-red']).toBe('var(--berry)');
    expect(Object.keys(vars)).toHaveLength(Object.keys(BOARD_TOKENS).length);
  });

  it('tỉ lệ tương phản: đen / trắng là 21:1, cùng màu là 1:1', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#d2405a', '#d2405a')).toBe(1);
  });
});
