

import { C } from './ui.js';

const P = .9, S = .5;
function line(g, pts, a, w) {
  g.globalAlpha = a; g.lineWidth = w; g.beginPath();
  g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.stroke();
}
function circle(g, x, y, r, a, w) { g.globalAlpha = a; g.lineWidth = w; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke(); }

function fig(g, head, lines) {
  circle(g, head[0], head[1], head[2], P, 3.2);
  for (const l of lines) line(g, l, P, 3.2);
}
function dashed(g, pts, a = S) { g.setLineDash([5, 6]); line(g, pts, a, 2.2); g.setLineDash([]); }

const SCENES = {
  escape(g) {
    fig(g, [84, 62, 11], [[84, 74, 86, 128], [86, 128, 66, 150, 74, 176], [86, 128, 108, 146, 100, 172], [85, 88, 62, 70], [85, 88, 110, 72]]);
    g.globalAlpha = S; g.lineWidth = 2.6;
    g.beginPath(); g.roundRect(28, 196, 124, 22, 11); g.stroke();
    g.beginPath(); g.ellipse(34, 207, 5, 10, 0, 0, Math.PI * 2); g.stroke();
    line(g, [36, 222, 150, 222], S, 2);
    for (const [bx, by] of [[128, 34], [152, 50]]) line(g, [bx - 12, by - 6, bx, by, bx + 12, by - 6], P, 2.6);
    line(g, [40, 188, 52, 182], S, 2); line(g, [140, 188, 128, 182], S, 2);
  },
  break(g) {
    fig(g, [56, 72, 11], [[59, 84, 63, 142], [63, 142, 56, 182, 52, 222], [63, 142, 102, 130, 142, 122], [60, 96, 42, 112, 48, 132], [60, 96, 80, 106, 74, 120]]);
    g.globalAlpha = S; g.lineWidth = 2.4;
    g.strokeRect(147, 92, 7, 58); g.strokeRect(159, 92, 7, 58);
    line(g, [145, 116, 151, 121, 157, 115, 163, 121, 169, 116], P, 2.2);
    line(g, [168, 102, 177, 95], S, 2.2); line(g, [170, 132, 178, 139], S, 2.2); line(g, [171, 118, 179, 118], S, 2.2);
  },
  speedkick(g) {
    g.globalAlpha = S; g.lineWidth = 2.4; g.beginPath(); g.roundRect(36, 34, 108, 44, 22); g.stroke();
    circle(g, 60, 56, 11, S, 2.4); circle(g, 90, 56, 11, S, 2.4);
    g.globalAlpha = .55; g.fillStyle = C.lit; g.beginPath(); g.arc(120, 56, 11, 0, Math.PI * 2); g.fill();
    circle(g, 120, 56, 11, P, 2.4);
    dashed(g, [18, 134, 168, 134]);
    fig(g, [74, 112, 10], [[76, 123, 80, 172], [80, 172, 76, 206, 74, 240], [80, 172, 112, 154, 142, 134], [77, 136, 60, 150, 64, 166], [77, 136, 94, 146, 90, 162]]);
  },
  fight(g) {
    g.globalAlpha = S; g.lineWidth = 2.4;
    g.strokeRect(14, 30, 68, 9); g.strokeRect(98, 30, 68, 9);
    line(g, [18, 34.5, 64, 34.5], P, 3); line(g, [124, 34.5, 162, 34.5], P, 3);
    fig(g, [48, 100, 10], [[50, 111, 52, 162], [52, 162, 42, 200, 38, 238], [52, 162, 62, 200, 66, 238], [51, 124, 66, 128, 74, 116], [51, 124, 62, 140, 72, 134]]);
    fig(g, [138, 98, 10], [[136, 109, 132, 160], [132, 160, 136, 200, 138, 238], [132, 160, 106, 140, 80, 140], [135, 122, 150, 134, 152, 150], [135, 122, 122, 128, 118, 116]]);
  },
  wall(g) {
    g.globalAlpha = S; g.lineWidth = 2.4; g.beginPath(); g.roundRect(18, 30, 144, 214, 12); g.stroke();
    fig(g, [90, 80, 11], [[90, 92, 90, 150], [90, 102, 66, 98, 46, 72], [90, 102, 114, 98, 134, 72], [90, 150, 72, 190, 60, 228], [90, 150, 108, 190, 120, 228]]);
  },
  race(g) {
    line(g, [82, 34, 14, 248], S, 2.4); line(g, [98, 34, 166, 248], S, 2.4);
    line(g, [52, 150, 52, 132, 128, 132, 128, 150], S + .1, 2.6);
    line(g, [70, 96, 70, 86, 110, 86, 110, 96], S, 2.2);
    line(g, [82, 62, 82, 57, 98, 57, 98, 62], S - .1, 2);
    fig(g, [90, 178, 9], [[90, 188, 90, 222], [90, 196, 72, 206, 66, 194], [90, 196, 108, 204, 114, 216], [90, 222, 80, 236, 82, 249], [90, 222, 102, 232, 98, 244]]);
  },
  jumprace(g) {
    g.globalAlpha = S; g.lineWidth = 2.4; g.beginPath(); g.roundRect(104, 26, 34, 200, 10); g.roundRect(142, 26, 34, 200, 10); g.stroke();
    line(g, [104, 44, 176, 44], P, 2.4);
    g.globalAlpha = P; g.lineWidth = 2.6; g.beginPath(); g.roundRect(112, 150, 18, 30, 6); g.roundRect(150, 96, 18, 30, 6); g.stroke();
    fig(g, [52, 92, 11], [[52, 104, 52, 160], [52, 114, 30, 96, 24, 78], [52, 114, 74, 96, 80, 78], [52, 160, 40, 186, 44, 210], [52, 160, 64, 186, 60, 210]]);
    dashed(g, [30, 234, 74, 234]); line(g, [40, 222, 52, 216, 64, 222], S, 2);
  },
  dodge(g) {
    fig(g, [64, 128, 10], [[72, 137, 96, 184], [96, 184, 80, 214, 78, 244], [96, 184, 114, 214, 120, 244], [78, 148, 58, 160, 52, 178], [78, 148, 98, 152, 110, 164]]);
    circle(g, 128, 92, 11, S + .1, 2.4); dashed(g, [142, 92, 176, 92]);
    circle(g, 38, 60, 9, S, 2.4); dashed(g, [38, 40, 38, 20], S - .1);
    circle(g, 150, 204, 9, S, 2.4); dashed(g, [162, 204, 178, 204]);
  }
};

export function drawScene(g, id, x, y, col = C.lit, s = 1) {
  const f = SCENES[id];
  if (!f) return;
  g.save();
  g.translate(x, y); if (s !== 1) g.scale(s, s);
  g.strokeStyle = col; g.lineCap = 'round'; g.lineJoin = 'round';
  f(g);
  g.restore();
}
