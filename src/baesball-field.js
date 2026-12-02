const WIDTH = 960;
const HEIGHT = 580;
const MOUND = { x: 487, y: 259 };
const PLATE = { x: 490, y: 443 };

function polygon(ctx, points, color) {
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

function line(ctx, points, color, width) {
  ctx.beginPath();
  points.forEach(([x, y], index) => index ? ctx.lineTo(x, y) : ctx.moveTo(x, y));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.stroke();
}

function ellipse(ctx, x, y, rx, ry, color) {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}

function label(ctx, text, x, y, color = '#f2f6e9') {
  ctx.font = '700 14px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = '#112219';
  ctx.fillRect(x - 24, y - 17, 48, 23);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawPark(ctx) {
  const sky = ctx.createLinearGradient(0, 0, 0, 174);
  sky.addColorStop(0, '#142821');
  sky.addColorStop(1, '#45664a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  for (const side of [90, 870]) {
    line(ctx, [[side, 123], [side, 37]], '#73927d', 4);
    ctx.fillStyle = '#a9c3a2';
    ctx.fillRect(side - 21, 32, 42, 15);
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = i % 2 ? '#d5e3c9' : '#83a68b';
      ctx.fillRect(side - 18 + i * 5.5, 35, 3.5, 9);
    }
  }
  polygon(ctx, [[0, 80], [176, 99], [292, 109], [650, 109], [810, 94], [960, 79], [960, 174], [0, 174]], '#203e2e');
  for (let i = 0; i < 5; i++) {
    line(ctx, [[0, 92 + i * 12], [260, 111 + i * 10], [691, 111 + i * 10], [960, 92 + i * 12]], '#385545', 3);
    for (let x = 13 + i * 7; x < WIDTH; x += 19) {
      const y = 101 + i * 10 + 12 * Math.sin(Math.PI * x / WIDTH);
      ellipse(ctx, x, y, 2.3, 1.6, ['#8aa283', '#6c8d74', '#344e3b'][(x + i) % 3]);
    }
  }
  polygon(ctx, [[0, 141], [300, 165], [660, 165], [960, 141], [960, 199], [0, 199]], '#214c37');
  line(ctx, [[0, 143], [300, 166], [660, 166], [960, 143]], '#afcf84', 3);

  const grass = ctx.createLinearGradient(0, 169, 0, HEIGHT);
  grass.addColorStop(0, '#345f42');
  grass.addColorStop(1, '#193f2e');
  ctx.fillStyle = grass;
  ctx.fillRect(0, 169, WIDTH, HEIGHT - 169);
  for (let i = -4; i < 7; i++) {
    polygon(ctx, [[450 + 35 * i, 169], [466 + 35 * i, 169], [528 + 133 * i, 580], [462 + 133 * i, 580]], '#9cb68112');
  }
  for (let y = 177; y < HEIGHT; y += 9) {
    for (let x = (y % 22); x < WIDTH; x += 23) {
      ctx.fillStyle = '#daecad13';
      ctx.fillRect(x, y, 2 + (y > 350), 1);
    }
  }
  polygon(ctx, [[490, 183], [736, 291], [490, 490], [242, 291]], '#917351');
  polygon(ctx, [[490, 206], [694, 291], [490, 451], [283, 291]], '#395f43');
  polygon(ctx, [[490, 212], [682, 292], [490, 440], [296, 292]], '#3f6848');
  ellipse(ctx, 490, 427, 98, 45, '#917351');
  ellipse(ctx, 490, 427, 92, 39, '#a08058');
  ellipse(ctx, 487, 267, 47, 17, '#805e44');
  ellipse(ctx, 487, 264, 43, 14, '#ab865f');
  line(ctx, [[470, 263], [505, 263]], '#dfd6bd', 3);
  line(ctx, [[57, 158], [490, 436], [903, 157]], '#e9e5cfb0', 2);
  for (const [x, y] of [[252, 281], [728, 280], [490, 180]]) {
    polygon(ctx, [[x, y - 6], [x + 12, y], [x, y + 6], [x - 12, y]], '#f4e9ce');
  }
  polygon(ctx, [[472, 430], [508, 430], [507, 440], [490, 450], [473, 440]], '#f0e4c9');
  const vignette = ctx.createLinearGradient(0, 460, 0, HEIGHT);
  vignette.addColorStop(0, '#081d1700');
  vignette.addColorStop(1, '#081d17bb');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 460, WIDTH, 120);
}

function player(ctx, { x, y, scale, aspect, color, skin, name, pose = 0 }) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale * aspect, scale);
  ellipse(ctx, 0, 3, 26, 8, '#071c1766');
  line(ctx, [[-6, -25], [-12 - pose * 6, -4], [-18 - pose * 6, 0]], '#dce5d2', 8);
  line(ctx, [[6, -25], [14, -5], [18, 0]], '#dce5d2', 8);
  line(ctx, [[-22 - pose * 6, 0], [-13 - pose * 6, 0]], '#26342f', 5);
  line(ctx, [[14, 0], [23, 0]], '#26342f', 5);
  polygon(ctx, [[-14, -54], [13, -54], [10, -25], [-10, -25]], color);
  line(ctx, [[0, -52], [0, -29]], '#233c2d80', 2);
  ellipse(ctx, 0, -65, 10, 11, skin);
  ellipse(ctx, 0, -71, 11, 6, color);
  line(ctx, [[-11, -68], [8, -68]], '#243f33', 3);
  if (name === 'EVE') {
    const end = pose ? [115, -22] : [-32, -91];
    const grip = pose ? [25, -48] : [-11, -49];
    line(ctx, [[12, -51], [18, -37], grip], skin, 7);
    line(ctx, [[-13, -50], [-20, -43], grip], skin, 7);
    line(ctx, [grip, end], '#f1d292', 6);
    line(ctx, [grip, [grip[0] + (pose ? 9 : -5), grip[1] - 6]], '#2d3730', 5);
    if (pose) {
      ctx.beginPath();
      ctx.ellipse(13, -48, 53, 19, -.16, -2.9, .2);
      ctx.strokeStyle = '#e4f59998';
      ctx.lineWidth = 3;
      ctx.stroke();
    }
  } else {
    const arm = name === 'ALICE' ? [28, -47 - 24 * pose] : [-21, -47];
    line(ctx, [[12, -49], arm], skin, 7);
    line(ctx, [[-12, -49], [-20, -43], [-8, -41]], skin, 7);
    ellipse(ctx, name === 'BOB' ? -22 : -8, -42, 9, 7, '#4f392d');
    if (name === 'BOB') {
      polygon(ctx, [[-10, -51], [10, -51], [12, -29], [-12, -29]], '#233e3f');
      line(ctx, [[-8, -45], [8, -45]], '#78968a', 2);
      line(ctx, [[-8, -64], [8, -64]], '#314641', 3);
    }
  }
  ctx.restore();
  label(ctx, name, x, y + (name === 'ALICE' ? 24 : 23), name === 'EVE' ? '#daf68b' : '#eaf2de');
}

export function pitchPosition(pitch, progress) {
  const t = Math.max(0, progress);
  const approach = Math.min(t, 1.12);
  const bend = pitch.late ? Math.pow(approach, 4) : Math.sin(approach * Math.PI) + approach * .22;
  return {
    x: MOUND.x + 20 * (1 - approach) + pitch.curve * bend,
    y: MOUND.y - 54 + (PLATE.y - MOUND.y + 54) * approach ** pitch.acceleration,
    radius: 5 + 8 * approach,
  };
}

export function createDiamond(canvas) {
  const ctx = canvas.getContext('2d', { alpha: false });
  const park = document.createElement('canvas');
  const parkContext = park.getContext('2d');
  let scene = {};

  function draw(next = scene) {
    scene = next;
    const { pitch, progress, windup = 0, live = false, swing = false, hit = false, flight = 0, reduced = false } = scene;
    ctx.setTransform(canvas.width / WIDTH, 0, 0, canvas.height / HEIGHT, 0, 0);
    ctx.drawImage(park, 0, 0, WIDTH, HEIGHT);
    const aspect = Math.min(1, canvas.height * WIDTH / (canvas.width * HEIGHT));
    player(ctx, {x: 487, y: 263, scale: .77, aspect, color: '#d7a272', skin: '#bd805a', name: 'ALICE', pose: windup});
    player(ctx, {x: 552, y: 474, scale: .9, aspect, color: '#87b7a5', skin: '#c79670', name: 'BOB'});
    player(ctx, {x: 389, y: 466, scale: 1.12, aspect, color: '#bbd769', skin: '#a86e50', name: 'EVE', pose: swing ? 1 : 0});
    const target = pitch ? pitchPosition(pitch, 1) : PLATE;
    ctx.beginPath();
    ctx.ellipse(target.x, target.y, 25, 16, 0, 0, Math.PI * 2);
    ctx.fillStyle = live ? '#d7f48066' : '#132d2099';
    ctx.fill();
    ctx.setLineDash(live ? [] : [6, 5]);
    ctx.strokeStyle = live ? '#edffac' : '#e8f6a5';
    ctx.lineWidth = live ? 3 : 2;
    ctx.stroke();
    ctx.setLineDash([]);

    if (pitch && progress !== undefined) {
      const last = pitchPosition(pitch, progress);
      if (hit) {
        const x = last.x + 300 * flight;
        const y = last.y - 285 * flight - 92 * Math.sin(flight * Math.PI);
        ellipse(ctx, x, y, last.radius * (1 - flight * .72), last.radius * (1 - flight * .72), '#f5fbdd');
      } else {
        for (let i = reduced ? 0 : 4; i > 0; i--) {
          const tail = pitchPosition(pitch, progress - i * .037);
          ellipse(ctx, tail.x, tail.y, tail.radius * (1 - .1 * i), tail.radius * (1 - .1 * i), '#e2f3a1' + ['','4a','32','23','16'][i]);
        }
        ellipse(ctx, last.x, last.y, last.radius + 5, last.radius + 5, '#daef8160');
        ellipse(ctx, last.x, last.y, last.radius, last.radius, '#f3f4dd');
        ctx.beginPath();
        ctx.arc(last.x - last.radius * .82, last.y, last.radius * .63, -.87, .87);
        ctx.moveTo(last.x + last.radius * .43, last.y + last.radius * .48);
        ctx.arc(last.x + last.radius * .82, last.y, last.radius * .63, 2.27, 4.01);
        ctx.strokeStyle = '#ac6951';
        ctx.lineWidth = 1.35;
        ctx.stroke();
      }
    } else if (hit) {
      ellipse(ctx, target.x, target.y, 34, 25, '#d6ee9a70');
    }
  }

  function resize() {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    const scale = Math.min(devicePixelRatio, 2);
    const pixelsWide = Math.round(width * scale), pixelsHigh = Math.round(height * scale);
    if (park.width === pixelsWide && park.height === pixelsHigh) return;
    canvas.width = park.width = pixelsWide;
    canvas.height = park.height = pixelsHigh;
    parkContext.setTransform(park.width / WIDTH, 0, 0, park.height / HEIGHT, 0, 0);
    drawPark(parkContext);
    draw();
  }
  new ResizeObserver(resize).observe(canvas);
  resize();
  return { draw };
}
