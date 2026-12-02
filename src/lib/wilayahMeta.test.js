import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_SITE_URL,
  applyRouteMetaToHtml,
  buildRootMeta,
  buildSitemapXml,
  buildSubdistrictMeta,
  buildVillageMeta,
  buildWilayahRouteMetas,
  escapeHtml,
  hasExplicitSiteUrl,
  resolveSiteUrl,
} from './wilayahMeta';
import {
  createWilayahPrerenderPlugin,
  prerenderWilayahFiles,
  writeSitemapFile,
} from '../../scripts/prerenderWilayahHtml.js';
import wilayahData from '../../supabase/data/gresik-wilayah.json';

const SAMPLE_HTML = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="UTF-8" />
    <meta name="description" content="Lama" />
    <meta property="og:title" content="Lama" />
    <meta property="og:description" content="Lama" />
    <meta property="og:image" content="/logo-kdkmp.jpg" />
    <meta property="og:type" content="website" />
    <title>Lama</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>`;

describe('wilayahMeta', () => {
  it('resolves site URL and explicit og:url flag safely across environments', () => {
    expect(resolveSiteUrl({})).toBe(DEFAULT_SITE_URL);
    expect(hasExplicitSiteUrl({})).toBe(false);

    expect(resolveSiteUrl({ VITE_SITE_URL: 'https://kdkmpgresik.my.id/' })).toBe(
      'https://kdkmpgresik.my.id'
    );
    expect(hasExplicitSiteUrl({ VITE_SITE_URL: 'https://kdkmpgresik.my.id/' })).toBe(
      true
    );

    expect(
      resolveSiteUrl({
        CF_PAGES: '1',
        CF_PAGES_BRANCH: 'feat/preview',
        CF_PAGES_URL: 'https://abc123.katalog-kdkmp-gresik.pages.dev/',
      })
    ).toBe('https://abc123.katalog-kdkmp-gresik.pages.dev');

    expect(
      resolveSiteUrl({
        CF_PAGES: '1',
        CF_PAGES_BRANCH: 'main',
        CF_PAGES_URL: 'https://katalog-kdkmp-gresik.pages.dev',
      })
    ).toBe(DEFAULT_SITE_URL);
  });

  it('builds root, subdistrict, desa, and kelurahan metadata correctly', () => {
    const rootMeta = buildRootMeta({
      siteUrl: 'https://kdkmpgresik.my.id',
      includeOgUrl: true,
    });
    expect(rootMeta.outputRelativePath).toBe('index.html');
    expect(rootMeta.image).toBe('https://kdkmpgresik.my.id/logo-kdkmp.jpg');
    expect(rootMeta.url).toBe('https://kdkmpgresik.my.id/');

    const subMeta = buildSubdistrictMeta({ name: 'Sidayu', slug: 'sidayu' });
    expect(subMeta).toMatchObject({
      routePath: '/sidayu',
      outputRelativePath: 'sidayu.html',
      title: 'KDKMP Kec. Sidayu – Katalog KDKMP Gresik',
      ogTitle: 'Katalog KDKMP Kec. Sidayu',
      description:
        'Daftar Koperasi Desa/Kelurahan Merah Putih (KDKMP) Kecamatan Sidayu, Kabupaten Gresik.',
      image: 'https://kdkmpgresik.my.id/logo-kdkmp.jpg',
    });

    const desaMeta = buildVillageMeta(
      {
        name: 'Golokan',
        slug: 'golokan',
        subdistrict_slug: 'sidayu',
        type: 'desa',
        default_business_name: 'KDKMP Desa Golokan',
      },
      { name: 'Sidayu', slug: 'sidayu' }
    );
    expect(desaMeta).toMatchObject({
      routePath: '/sidayu/golokan',
      outputRelativePath: 'sidayu/golokan.html',
      title: 'KDKMP Desa Golokan, Kec. Sidayu – Katalog KDKMP Gresik',
      ogTitle: 'KDKMP Desa Golokan · Kec. Sidayu',
      description:
        'Katalog online Koperasi Desa Merah Putih (KDKMP) Desa Golokan, Kec. Sidayu, Kabupaten Gresik.',
    });

    const kelurahanMeta = buildVillageMeta(
      {
        name: 'Gulomantung',
        slug: 'gulomantung',
        subdistrict_slug: 'kebomas',
        type: 'kelurahan',
        default_business_name: 'KDKMP Kelurahan Gulomantung',
      },
      { name: 'Kebomas', slug: 'kebomas' }
    );
    expect(kelurahanMeta).toMatchObject({
      routePath: '/kebomas/gulomantung',
      outputRelativePath: 'kebomas/gulomantung.html',
      title: 'KDKMP Kelurahan Gulomantung, Kec. Kebomas – Katalog KDKMP Gresik',
      ogTitle: 'KDKMP Kelurahan Gulomantung · Kec. Kebomas',
      description:
        'Katalog online Koperasi Kelurahan Merah Putih (KDKMP) Kelurahan Gulomantung, Kec. Kebomas, Kabupaten Gresik.',
    });
  });

  it('rejects reserved slugs and unsafe path segments', () => {
    expect(buildSubdistrictMeta({ name: 'Admin', slug: 'admin' })).toBeNull();
    expect(buildSubdistrictMeta({ name: 'Evil', slug: '../etc' })).toBeNull();
    expect(
      buildVillageMeta(
        { name: 'Assets', slug: 'assets', subdistrict_slug: 'sidayu', type: 'desa' },
        { name: 'Sidayu', slug: 'sidayu' }
      )
    ).toBeNull();
    expect(
      buildVillageMeta(
        { name: 'Golokan', slug: 'golokan', subdistrict_slug: 'api', type: 'desa' },
        { name: 'Api', slug: 'api' }
      )
    ).toBeNull();
  });

  it('builds unique route metadata for all 18 subdistricts and 356 villages in Gresik', () => {
    const entries = buildWilayahRouteMetas(wilayahData);
    expect(entries).toHaveLength(
      wilayahData.summary.subdistricts_count + wilayahData.summary.total_villages
    );
    expect(entries).toHaveLength(374);

    const byPath = new Map(entries.map((entry) => [entry.outputRelativePath, entry]));
    expect(byPath.size).toBe(374);

    expect(byPath.get('sidayu.html')?.ogTitle).toBe('Katalog KDKMP Kec. Sidayu');
    expect(byPath.get('sidayu/golokan.html')?.ogTitle).toBe(
      'KDKMP Desa Golokan · Kec. Sidayu'
    );
    expect(byPath.get('kebomas/gulomantung.html')?.ogTitle).toBe(
      'KDKMP Kelurahan Gulomantung · Kec. Kebomas'
    );
    expect(byPath.get('dukun/gedongkedoan.html')?.ogTitle).toBe(
      "KDKMP Desa Gedongkedo'an · Kec. Dukun"
    );
  });

  it('injects and escapes Open Graph, Twitter, and title tags without overwriting og:image:alt', () => {
    const meta = buildVillageMeta(
      {
        name: "Gedongkedo'an",
        slug: 'gedongkedoan',
        subdistrict_slug: 'dukun',
        type: 'desa',
        default_business_name: "KDKMP Desa Gedongkedo'an",
      },
      { name: 'Dukun', slug: 'dukun' },
      { siteUrl: 'https://kdkmpgresik.my.id', includeOgUrl: true }
    );

    const rendered = applyRouteMetaToHtml(SAMPLE_HTML, meta);

    expect(rendered).toContain(
      `<title>${escapeHtml(meta.title)}</title>`
    );
    expect(rendered).toContain(
      `<meta property="og:title" content="${escapeHtml(meta.ogTitle)}" />`
    );
    expect(rendered).toContain(
      `<meta property="og:description" content="${escapeHtml(meta.description)}" />`
    );
    expect(rendered).toContain(
      '<meta property="og:image" content="https://kdkmpgresik.my.id/logo-kdkmp.jpg" />'
    );
    expect(rendered).toContain(
      `<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}" />`
    );
    expect(rendered).toContain(
      '<meta property="og:url" content="https://kdkmpgresik.my.id/dukun/gedongkedoan" />'
    );
    expect(rendered).toContain(
      '<meta name="twitter:card" content="summary" />'
    );
    expect(rendered.match(/property="og:image"/g)).toHaveLength(1);
    expect(rendered.match(/property="og:title"/g)).toHaveLength(1);
    expect(rendered.match(/<title>/g)).toHaveLength(1);

    const withoutUrl = applyRouteMetaToHtml(rendered, { ...meta, url: '' });
    expect(withoutUrl).not.toContain('property="og:url"');
  });

  it('prerenders HTML files cleanly into outDir via prerenderWilayahFiles', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kdkmp-prerender-'));
    try {
      const written = prerenderWilayahFiles({
        outDir: tmpDir,
        templateHtml: SAMPLE_HTML,
        wilayahData,
        env: { VITE_SITE_URL: 'https://kdkmpgresik.my.id' },
      });

      expect(written).toHaveLength(374);
      const golokanHtml = fs.readFileSync(
        path.join(tmpDir, 'sidayu', 'golokan.html'),
        'utf8'
      );
      expect(golokanHtml).toContain('KDKMP Desa Golokan · Kec. Sidayu');
      expect(golokanHtml).toContain(
        'https://kdkmpgresik.my.id/sidayu/golokan'
      );
      expect(golokanHtml).toContain(
        'https://kdkmpgresik.my.id/logo-kdkmp.jpg'
      );

      const sidayuHtml = fs.readFileSync(
        path.join(tmpDir, 'sidayu.html'),
        'utf8'
      );
      expect(sidayuHtml).toContain('Katalog KDKMP Kec. Sidayu');
      expect(sidayuHtml).toContain('https://kdkmpgresik.my.id/sidayu');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('builds valid sitemap.xml with root + all 374 territorial routes and respects resolveSiteUrl & reserved slugs', () => {
    const xmlDefault = buildSitemapXml(wilayahData);
    expect(xmlDefault.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true);
    expect(xmlDefault).toContain('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">');
    expect(xmlDefault).toContain('<loc>https://kdkmpgresik.my.id/</loc>');
    expect(xmlDefault).toContain('<loc>https://kdkmpgresik.my.id/sidayu</loc>');
    expect(xmlDefault).toContain('<loc>https://kdkmpgresik.my.id/sidayu/golokan</loc>');
    expect(xmlDefault).toContain('<loc>https://kdkmpgresik.my.id/kebomas/gulomantung</loc>');
    expect(xmlDefault.match(/<url>/g)).toHaveLength(375);
    expect(xmlDefault.match(/<loc>/g)).toHaveLength(375);

    const previewXml = buildSitemapXml(
      {
        subdistricts: [
          { name: 'Sidayu', slug: 'sidayu' },
          { name: 'Admin', slug: 'admin' },
          { name: 'Sidayu Duplicate', slug: 'sidayu' },
        ],
        villages: [
          { name: 'Golokan', slug: 'golokan', subdistrict_slug: 'sidayu', type: 'desa' },
          { name: 'Assets', slug: 'assets', subdistrict_slug: 'sidayu', type: 'desa' },
          { name: 'Bad', slug: '../etc', subdistrict_slug: 'sidayu', type: 'desa' },
        ],
      },
      {
        env: {
          CF_PAGES: '1',
          CF_PAGES_BRANCH: 'feat/sitemap',
          CF_PAGES_URL: 'https://preview.katalog-kdkmp-gresik.pages.dev/',
        },
      }
    );

    expect(previewXml.match(/<loc>/g)).toHaveLength(3);
    expect(previewXml).toContain(
      '<loc>https://preview.katalog-kdkmp-gresik.pages.dev/</loc>'
    );
    expect(previewXml).toContain(
      '<loc>https://preview.katalog-kdkmp-gresik.pages.dev/sidayu</loc>'
    );
    expect(previewXml).toContain(
      '<loc>https://preview.katalog-kdkmp-gresik.pages.dev/sidayu/golokan</loc>'
    );
    expect(previewXml).not.toContain('/admin');
    expect(previewXml).not.toContain('/assets');
    expect(previewXml).not.toContain('../etc');

    const escapedXml = buildSitemapXml(null, {
      siteUrl: 'https://example.test/?a=1&b=2',
    });
    expect(escapedXml).toContain(
      '<loc>https://example.test/?a=1&amp;b=2/</loc>'
    );
  });

  it('writes sitemap.xml into outDir via writeSitemapFile and createWilayahPrerenderPlugin', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'kdkmp-sitemap-'));
    try {
      const sitemapFile = writeSitemapFile({
        outDir: tmpDir,
        wilayahData,
        env: { VITE_SITE_URL: 'https://kdkmpgresik.my.id/' },
      });
      expect(sitemapFile).toBe('sitemap.xml');

      const directXml = fs.readFileSync(path.join(tmpDir, 'sitemap.xml'), 'utf8');
      expect(directXml.match(/<loc>/g)).toHaveLength(375);

      const distDir = path.join(tmpDir, 'dist');
      fs.mkdirSync(distDir, { recursive: true });
      fs.writeFileSync(path.join(distDir, 'index.html'), SAMPLE_HTML, 'utf8');

      const plugin = createWilayahPrerenderPlugin({
        env: { VITE_SITE_URL: 'https://kdkmpgresik.my.id' },
      });
      plugin.configResolved({ root: tmpDir, build: { outDir: 'dist' } });
      plugin.closeBundle();

      const emittedSitemap = fs.readFileSync(
        path.join(distDir, 'sitemap.xml'),
        'utf8'
      );
      expect(emittedSitemap).toContain('<loc>https://kdkmpgresik.my.id/</loc>');
      expect(emittedSitemap).toContain(
        '<loc>https://kdkmpgresik.my.id/sidayu/golokan</loc>'
      );
      expect(emittedSitemap.match(/<loc>/g)).toHaveLength(375);
      expect(fs.existsSync(path.join(distDir, 'sidayu', 'golokan.html'))).toBe(true);
      expect(fs.existsSync(path.join(distDir, '404.html'))).toBe(false);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
