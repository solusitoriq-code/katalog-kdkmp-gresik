-- =============================================================================
-- 0027_public_catalog_cache_and_indexes.sql
-- Optimasi indeks baca katalog publik serta RPC ringan get_village_live_status
-- untuk sinkronisasi status koperasi tanpa scan view direktori penuh.
-- =============================================================================

-- 1. INDEKS PENDUKUNG BACA KATALOG & DIREKTORI PUBLIK
CREATE INDEX IF NOT EXISTS idx_products_village_sort_name
  ON public.products (village_id, sort_order, name);

CREATE INDEX IF NOT EXISTS idx_villages_active_subdistrict_slug
  ON public.villages (subdistrict_id, slug)
  WHERE is_active = true;

CREATE INDEX IF NOT EXISTS idx_subdistricts_active_sort
  ON public.subdistricts (sort_order, name)
  WHERE is_active = true;

-- 2. RPC RINGAN: GET_VILLAGE_LIVE_STATUS(p_kecamatan, p_desa) -> JSONB / NULL
CREATE OR REPLACE FUNCTION public.get_village_live_status(
  p_kecamatan TEXT,
  p_desa TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_subdistrict RECORD;
  v_village RECORD;
  v_product_count INTEGER := 0;
  v_ready_product_count INTEGER := 0;
BEGIN
  IF p_kecamatan IS NULL OR p_desa IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT
    s.id,
    s.code,
    s.name,
    s.slug,
    s.sort_order
  INTO v_subdistrict
  FROM public.subdistricts s
  WHERE s.slug = lower(trim(p_kecamatan))
    AND s.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT
    v.id,
    v.code,
    v.subdistrict_id,
    v.name,
    v.slug,
    v.type,
    v.business_name,
    v.whatsapp_number,
    v.address,
    v.gmaps_url,
    v.logo_url,
    to_char(v.opening_hour, 'HH24:MI') AS opening_hour,
    to_char(v.closing_hour, 'HH24:MI') AS closing_hour,
    v.operating_hours,
    v.delivery_enabled,
    v.payment_methods,
    v.free_delivery_min,
    v.delivery_note,
    v.is_temp_closed,
    v.temp_close_note,
    v.delivery_fee,
    v.is_active,
    v.created_at,
    v.updated_at
  INTO v_village
  FROM public.villages v
  WHERE v.subdistrict_id = v_subdistrict.id
    AND v.slug = lower(trim(p_desa))
    AND v.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT
    COUNT(*)::INTEGER,
    COUNT(*) FILTER (WHERE p.stock_status <> 'habis')::INTEGER
  INTO v_product_count, v_ready_product_count
  FROM public.products p
  WHERE p.village_id = v_village.id;

  RETURN jsonb_build_object(
    'id', v_village.id,
    'code', v_village.code,
    'name', v_village.name,
    'slug', v_village.slug,
    'type', v_village.type,
    'business_name', v_village.business_name,
    'whatsapp_number', v_village.whatsapp_number,
    'address', v_village.address,
    'gmaps_url', v_village.gmaps_url,
    'logo_url', v_village.logo_url,
    'opening_hour', v_village.opening_hour,
    'closing_hour', v_village.closing_hour,
    'free_delivery_min', v_village.free_delivery_min,
    'delivery_note', v_village.delivery_note,
    'is_active', v_village.is_active,
    'subdistrict_id', v_village.subdistrict_id,
    'subdistrict_code', v_subdistrict.code,
    'subdistrict_name', v_subdistrict.name,
    'subdistrict_slug', v_subdistrict.slug,
    'subdistrict_sort_order', v_subdistrict.sort_order,
    'product_count', COALESCE(v_product_count, 0),
    'ready_product_count', COALESCE(v_ready_product_count, 0),
    'created_at', v_village.created_at,
    'updated_at', v_village.updated_at,
    'is_temp_closed', v_village.is_temp_closed,
    'temp_close_note', v_village.temp_close_note,
    'delivery_fee', v_village.delivery_fee,
    'operating_hours', v_village.operating_hours,
    'delivery_enabled', v_village.delivery_enabled,
    'payment_methods', v_village.payment_methods
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_village_live_status(TEXT, TEXT) TO anon, authenticated;
