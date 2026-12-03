import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const clientRoot = path.resolve(__dirname, '..');
const repoRoot = path.resolve(clientRoot, '..');
const docsDir = path.join(repoRoot, 'docs');
const configPath = path.join(repoRoot, 'config', 'course-majors.json');
const outDir = path.join(clientRoot, 'src', 'generated');
const outFile = path.join(outDir, 'snapshot.json');

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg']);
const ATTACHMENT_EXTENSIONS = new Set(['.pdf', '.doc', '.docx', '.zip', '.txt', '.mlx', '.ens']);

function normalizePosix(relPath) {
  return relPath.split(path.sep).join('/');
}

function parseFrontMatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) {
    return { data: {}, body: raw };
  }
  try {
    const parsed = yaml.load(match[1]);
    return {
      data: parsed && typeof parsed === 'object' ? parsed : {},
      body: raw.slice(match[0].length),
    };
  } catch {
    return { data: {}, body: raw };
  }
}

function extractTitle(body, relPath, frontMatterTitle) {
  if (typeof frontMatterTitle === 'string' && frontMatterTitle.trim()) {
    return frontMatterTitle.trim();
  }
  const h1 = body.match(/^#\s+(.+)$/m);
  if (h1) {
    return h1[1].replace(/\{#[^}]+\}/g, '').trim();
  }
  const base = path.posix.basename(relPath, '.md');
  if (base.toLowerCase() === 'index') {
    const parent = path.posix.dirname(relPath);
    return parent === '.' ? '首页' : path.posix.basename(parent);
  }
  return base;
}

function extractExcerpt(body) {
  const cleaned = body
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/^#+\s+.*$/gm, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^[=!?]{3,}.*$/gm, ' ')
    .replace(/\|/g, ' ')
    .replace(/[*_`~>]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 140);
}

function classifyChannel(relPath) {
  if (relPath.startsWith('课程/')) return '课程攻略';
  if (relPath.startsWith('学院汇总/')) return '学院汇总';
  if (relPath.startsWith('本科生课程/')) return '本科生课程';
  if (relPath.startsWith('新生专区/')) return '新生专区';
  if (relPath.startsWith('竞赛/') || relPath === '简介/竞赛.md') return '竞赛指南';
  if (relPath === '简介/升学.md' || relPath === '简介/工作.md') return '升学与就业';
  if (relPath === '简介/百科.md' || relPath === '简介/住宿信息.md') return '校园生活';
  if (relPath.startsWith('书籍资料/')) return '书籍资料';
  if (relPath.startsWith('课外拓展学习/')) return '课外拓展';
  return '关于与指南';
}

function classifyAssetModule(relPath) {
  if (relPath.startsWith('assets/courses/')) return 'course-assets';
  if (relPath.startsWith('课外拓展学习/')) return 'extra-images';
  return 'guide-assets';
}

function walkFiles(dir, baseDir = dir, list = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('~$') || entry.name === '.DS_Store') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === 'css' || entry.name === 'js') continue;
      walkFiles(full, baseDir, list);
    } else {
      list.push({
        full,
        rel: normalizePosix(path.relative(baseDir, full)),
      });
    }
  }
  return list;
}

function main() {
  if (!fs.existsSync(docsDir)) {
    throw new Error(`未找到 docs 目录：${docsDir}`);
  }
  const majors = JSON.parse(fs.readFileSync(configPath, 'utf8'));
  const files = walkFiles(docsDir).sort((a, b) => a.rel.localeCompare(b.rel, 'zh-Hans-CN'));

  const documents = [];
  const assets = [];

  for (const file of files) {
    const ext = path.extname(file.rel).toLowerCase();
    if (ext === '.md') {
      const raw = fs.readFileSync(file.full, 'utf8');
      const { data, body } = parseFrontMatter(raw);
      const isCourse = file.rel.startsWith('课程/') && Array.isArray(data.offerings);
      const title = extractTitle(body, file.rel, data.title);
      const channel = classifyChannel(file.rel);

      documents.push({
        path: file.rel,
        title,
        channel,
        isCourse,
        category: isCourse ? String(data.category || '') : undefined,
        offerings: isCourse
          ? data.offerings.map((item) => ({
              major: String(item.major ?? '').trim(),
              semester: String(item.semester ?? '').trim(),
              credits: String(item.credits ?? '').trim(),
              requirement: String(item.requirement ?? '').trim(),
              resources: String(item.resources ?? '').trim(),
            }))
          : undefined,
        excerpt: extractExcerpt(body),
        body,
      });
    } else if (IMAGE_EXTENSIONS.has(ext) || ATTACHMENT_EXTENSIONS.has(ext)) {
      const stat = fs.statSync(file.full);
      assets.push({
        path: file.rel,
        module: classifyAssetModule(file.rel),
        size: stat.size,
        ext: ext.replace('.', '').toUpperCase(),
        isImage: IMAGE_EXTENSIONS.has(ext),
      });
    }
  }

  const snapshot = {
    generatedAt: new Date().toISOString(),
    upstream: {
      owner: 'NBUComputerRepairClub',
      repo: 'nbu-icicles',
      branch: 'main',
    },
    majors,
    documents,
    assets,
  };

  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify(snapshot, null, 2), 'utf8');
  console.log(
    `[snapshot] Indexed ${documents.length} docs (${documents.filter((d) => d.isCourse).length} courses) and ${assets.length} remote-first assets (lightweight bundle).`
  );
}

main();
