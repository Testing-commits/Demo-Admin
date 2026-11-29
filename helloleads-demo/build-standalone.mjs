import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { sampleProject } from './src/tour/model.js';
import { renderTourHtml } from './src/tour/render-html.js';

const project = sampleProject();
const assets = new Map(await Promise.all(project.assets.map(async a => [a.id, `data:${a.mimeType};base64,${(await readFile(new URL(`./public/screens/${a.filename}`, import.meta.url))).toString('base64')}`])));
const destination = process.argv[2] || fileURLToPath(new URL('./HelloLeads-Full-Tour.html', import.meta.url));
await writeFile(destination, renderTourHtml(project, assets), 'utf8');
console.log(`Standalone tour generated: ${destination}`);
