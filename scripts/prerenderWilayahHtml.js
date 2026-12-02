import fs from 'node:fs';
import path from 'node:path';
import {
  applyRouteMetaToHtml,
  buildRootMeta,
  buildSitemapXml,
  buildWilayahRouteMetas,
  hasExplicitSiteUrl,
  resolveSiteUrl,
} from '../src/lib/wilayahMeta.js';

const DEFAULT_WILAYAH_JSON_PATH = path.resolve(
  process.cwd(),
  'supabase/data/gresik-wilayah.json'
);

/**
 * Generates static HTML files in outDir for each subdistrict and village/kelurahan route.
 */
export function prerenderWilayahFiles({
  outDir,
  templateHtml,
  wilayahData,
  env = process.env,
}) {
  const resolvedOutDir = path.resolve(outDir);
  const siteUrl = resolveSiteUrl(env);
  const includeOgUrl = hasExplicitSiteUrl(env);
  const routeMetas = buildWilayahRouteMetas(wilayahData, {
    siteUrl,
    includeOgUrl,
  });

  const writtenFiles = [];
  for (const meta of routeMetas) {
    const targetPath = path.resolve(resolvedOutDir, meta.outputRelativePath);
    const rel = path.relative(resolvedOutDir, targetPath);
    if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) {
      throw new Error(`Invalid prerender output path: ${meta.outputRelativePath}`);
    }

    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, applyRouteMetaToHtml(templateHtml, meta), 'utf8');
    writtenFiles.push(meta.outputRelativePath);
  }

  return writtenFiles;
}

/**
 * Generates and writes sitemap.xml into outDir from territorial route metadata.
 */
export function writeSitemapFile({
  outDir,
  wilayahData,
  env = process.env,
  siteUrl,
}) {
  const resolvedOutDir = path.resolve(outDir);
  fs.mkdirSync(resolvedOutDir, { recursive: true });
  const targetPath = path.join(resolvedOutDir, 'sitemap.xml');
  const xml = buildSitemapXml(wilayahData, { siteUrl, env });
  fs.writeFileSync(targetPath, xml, 'utf8');
  return 'sitemap.xml';
}

/**
 * Vite build plugin that enriches dist/index.html, prerenders territorial route HTML files, and emits dist/sitemap.xml.
 */
export function createWilayahPrerenderPlugin({
  env = process.env,
  wilayahJsonPath = DEFAULT_WILAYAH_JSON_PATH,
} = {}) {
  let outDir = '';
  const siteUrl = resolveSiteUrl(env);
  const includeOgUrl = hasExplicitSiteUrl(env);

  return {
    name: 'kdkmp-wilayah-prerender',
    apply: 'build',
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
    },
    transformIndexHtml(html) {
      return applyRouteMetaToHtml(
        html,
        buildRootMeta({ siteUrl, includeOgUrl })
      );
    },
    closeBundle() {
      const indexPath = path.join(outDir, 'index.html');
      if (!fs.existsSync(indexPath)) return;

      const templateHtml = fs.readFileSync(indexPath, 'utf8');
      const wilayahData = JSON.parse(fs.readFileSync(wilayahJsonPath, 'utf8'));
      const writtenFiles = prerenderWilayahFiles({
        outDir,
        templateHtml,
        wilayahData,
        env,
      });
      const sitemapFile = writeSitemapFile({
        outDir,
        wilayahData,
        env,
      });

      console.info(
        `[wilayah-prerender] Generated ${writtenFiles.length} territorial HTML files and ${sitemapFile}.`
      );
    },
  };
}
