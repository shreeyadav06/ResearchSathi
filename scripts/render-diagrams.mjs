import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const SRC_FILE = path.join(ROOT, 'docs', 'diagrams', 'src', 'diagrams.json');
const OUT_DIR = path.join(ROOT, 'docs', 'diagrams');

const THEMES = {
  light: {
    canvasBg: '#D9C9A5',
    canvasDot: '#141413',
    canvasDotOpacity: '0.10',
    groupTones: {
      cream: { fill: '#EEE4D1', stroke: '#141413', title: '#141413' },
      tan: { fill: '#E5D7BA', stroke: '#141413', title: '#141413' },
      accent: { fill: '#F3DDD7', stroke: '#C4452D', title: '#8A2B19' }
    },
    nodeTones: {
      card: { fill: '#FFFFFF', stroke: '#141413', shadow: '#141413', title: '#141413', sub: '#46433E' },
      primary: { fill: '#C4452D', stroke: '#141413', shadow: '#141413', title: '#FFFFFF', sub: '#FDECE8' }
    },
    titleText: '#141413',
    edgeStroke: '#141413',
    edgeLabelBg: '#EEE4D1',
    edgeLabelText: '#141413',
    edgeLabelStroke: '#141413'
  },
  dark: {
    canvasBg: '#141413',
    canvasDot: '#D9C9A5',
    canvasDotOpacity: '0.10',
    groupTones: {
      cream: { fill: '#1F1E1A', stroke: '#5E574B', title: '#EEE4D1' },
      tan: { fill: '#26241F', stroke: '#6B6253', title: '#D9C9A5' },
      accent: { fill: '#2B1B18', stroke: '#E05A3F', title: '#F4A696' }
    },
    nodeTones: {
      card: { fill: '#2A2823', stroke: '#D9C9A5', shadow: '#090908', title: '#EEE4D1', sub: '#C6B99E' },
      primary: { fill: '#C4452D', stroke: '#EEE4D1', shadow: '#090908', title: '#FFFFFF', sub: '#FDECE8' }
    },
    titleText: '#EEE4D1',
    edgeStroke: '#D9C9A5',
    edgeLabelBg: '#1C1B18',
    edgeLabelText: '#EEE4D1',
    edgeLabelStroke: '#6B6253'
  }
};

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function getAnchor(node, side) {
  switch (side) {
    case 'top':
      return { x: node.x + node.w / 2, y: node.y };
    case 'bottom':
      return { x: node.x + node.w / 2, y: node.y + node.h };
    case 'left':
      return { x: node.x, y: node.y + node.h / 2 };
    case 'right':
    default:
      return { x: node.x + node.w, y: node.y + node.h / 2 };
  }
}

function buildEdgePath(fromPt, toPt, exitSide, enterSide) {
  const dx = toPt.x - fromPt.x;
  const dy = toPt.y - fromPt.y;

  if (Math.abs(dx) < 2 || Math.abs(dy) < 2) {
    return {
      d: `M ${fromPt.x} ${fromPt.y} L ${toPt.x} ${toPt.y}`,
      midX: (fromPt.x + toPt.x) / 2,
      midY: (fromPt.y + toPt.y) / 2
    };
  }

  if (exitSide === 'bottom' && enterSide === 'top') {
    const midY = fromPt.y + dy * 0.5;
    return {
      d: `M ${fromPt.x} ${fromPt.y} L ${fromPt.x} ${midY} L ${toPt.x} ${midY} L ${toPt.x} ${toPt.y}`,
      midX: (fromPt.x + toPt.x) / 2,
      midY
    };
  }

  const midX = fromPt.x + dx * 0.5;
  return {
    d: `M ${fromPt.x} ${fromPt.y} L ${midX} ${fromPt.y} L ${midX} ${toPt.y} L ${toPt.x} ${toPt.y}`,
    midX,
    midY: (fromPt.y + toPt.y) / 2
  };
}

function renderDiagramSvg(diagram, themeName) {
  const theme = THEMES[themeName];
  const nodeMap = new Map(diagram.nodes.map((n) => [n.id, n]));
  const totalHeight = diagram.height + 46;
  const markerId = `arrow-${diagram.id}-${themeName}`;
  const gridId = `grid-${diagram.id}-${themeName}`;

  const parts = [];
  parts.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${diagram.width} ${totalHeight}" width="100%" role="img" aria-label="${escapeXml(diagram.title)}">`
  );
  parts.push(`  <title>${escapeXml(diagram.title)}</title>`);
  parts.push(`  <style>
    .diag-title { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; font-weight: 800; }
    .group-title { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; font-weight: 700; }
    .node-title { font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; font-weight: 700; }
    .node-sub { font-family: ui-monospace, 'Cascadia Code', Consolas, monospace; font-weight: 500; }
    .edge-text { font-family: ui-monospace, 'Cascadia Code', Consolas, monospace; font-weight: 600; }
  </style>`);
  parts.push(`  <defs>`);
  parts.push(`    <pattern id="${gridId}" width="24" height="24" patternUnits="userSpaceOnUse">`);
  parts.push(`      <circle cx="12" cy="12" r="1.4" fill="${theme.canvasDot}" fill-opacity="${theme.canvasDotOpacity}"/>`);
  parts.push(`    </pattern>`);
  parts.push(`    <marker id="${markerId}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">`);
  parts.push(`      <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="${theme.edgeStroke}"/>`);
  parts.push(`    </marker>`);
  parts.push(`  </defs>`);

  // Canvas backdrop
  parts.push(`  <rect width="${diagram.width}" height="${totalHeight}" rx="16" fill="${theme.canvasBg}"/>`);
  parts.push(`  <rect width="${diagram.width}" height="${totalHeight}" rx="16" fill="url(#${gridId})"/>`);
  parts.push(`  <text x="34" y="34" font-size="18" fill="${theme.titleText}" class="diag-title">${escapeXml(diagram.title)}</text>`);

  // Shift diagram groups/nodes/edges down cleanly below title
  parts.push(`  <g transform="translate(0, 42)">`);

  // Groups
  for (const grp of diagram.groups || []) {
    const gt = theme.groupTones[grp.tone] || theme.groupTones.cream;
    parts.push(`    <rect x="${grp.x}" y="${grp.y}" width="${grp.w}" height="${grp.h}" rx="12" fill="${gt.fill}" stroke="${gt.stroke}" stroke-width="2" stroke-dasharray="6 4"/>`);
    parts.push(`    <text x="${grp.x + 16}" y="${grp.y + 24}" font-size="13.5" fill="${gt.title}" class="group-title">${escapeXml(grp.label)}</text>`);
  }

  // Edges first, then label pills after nodes so labels remain readable
  const edgeLabels = [];
  for (const edge of diagram.edges || []) {
    const fromNode = nodeMap.get(edge.from);
    const toNode = nodeMap.get(edge.to);
    if (!fromNode || !toNode) {
      throw new Error(`Invalid edge in diagram ${diagram.id}: ${edge.from} -> ${edge.to}`);
    }
    const exitSide = edge.exit || 'right';
    const enterSide = edge.enter || 'left';
    const fromPt = getAnchor(fromNode, exitSide);
    const toPt = getAnchor(toNode, enterSide);
    const geom = buildEdgePath(fromPt, toPt, exitSide, enterSide);
    parts.push(`    <path d="${geom.d}" fill="none" stroke="${theme.edgeStroke}" stroke-width="2.2" stroke-linejoin="round" marker-end="url(#${markerId})"/>`);
    if (edge.label) {
      edgeLabels.push({ label: edge.label, x: geom.midX, y: geom.midY });
    }
  }

  // Nodes
  for (const node of diagram.nodes) {
    const nt = theme.nodeTones[node.tone] || theme.nodeTones.card;
    parts.push(`    <rect x="${node.x + 4}" y="${node.y + 4}" width="${node.w}" height="${node.h}" rx="10" fill="${nt.shadow}"/>`);
    parts.push(`    <rect x="${node.x}" y="${node.y}" width="${node.w}" height="${node.h}" rx="10" fill="${nt.fill}" stroke="${nt.stroke}" stroke-width="2.2"/>`);
    const cx = node.x + node.w / 2;
    parts.push(`    <text x="${cx}" y="${node.y + 29}" text-anchor="middle" font-size="15" fill="${nt.title}" class="node-title">${escapeXml(node.label)}</text>`);
    if (node.sub) {
      parts.push(`    <text x="${cx}" y="${node.y + 52}" text-anchor="middle" font-size="12.5" fill="${nt.sub}" class="node-sub">${escapeXml(node.sub)}</text>`);
    }
  }

  // Edge labels
  for (const el of edgeLabels) {
    const padW = Math.max(70, el.label.length * 7.6 + 18);
    const x = el.x - padW / 2;
    const y = el.y - 11;
    parts.push(`    <rect x="${x}" y="${y}" width="${padW}" height="22" rx="6" fill="${theme.edgeLabelBg}" stroke="${theme.edgeLabelStroke}" stroke-width="1.2"/>`);
    parts.push(`    <text x="${el.x}" y="${el.y + 4}" text-anchor="middle" font-size="11.5" fill="${theme.edgeLabelText}" class="edge-text">${escapeXml(el.label)}</text>`);
  }

  parts.push(`  </g>`);
  parts.push(`</svg>\n`);
  return parts.join('\n');
}

function main() {
  const raw = fs.readFileSync(SRC_FILE, 'utf8');
  const spec = JSON.parse(raw);
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const results = [];
  for (const diagram of spec.diagrams) {
    for (const theme of ['light', 'dark']) {
      const svg = renderDiagramSvg(diagram, theme);
      const outPath = path.join(OUT_DIR, `${diagram.id}-${theme}.svg`);
      fs.writeFileSync(outPath, svg, 'utf8');
      const sizeBytes = Buffer.byteLength(svg, 'utf8');
      results.push({ id: diagram.id, theme, path: path.relative(ROOT, outPath), sizeBytes });
    }
  }

  console.log(`Rendered ${results.length} diagram SVGs from ${path.relative(ROOT, SRC_FILE)}:`);
  for (const r of results) {
    console.log(`  - ${r.path} (${(r.sizeBytes / 1024).toFixed(2)} KB)`);
  }
}

main();
