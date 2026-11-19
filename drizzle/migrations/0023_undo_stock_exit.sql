ALTER TABLE public.stock_movements ADD COLUMN IF NOT EXISTS reversed_at timestamptz;

CREATE OR REPLACE FUNCTION public.undo_stock_exit(_movement_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE m public.stock_movements;
BEGIN
  IF NOT (public.is_admin() OR (public.is_active_user() AND (public.is_stockist() OR public.has_role(auth.uid(), 'rep_level2')))) THEN RAISE EXCEPTION 'Sem permissão'; END IF;
  SELECT * INTO m FROM public.stock_movements WHERE id = _movement_id FOR UPDATE;
  IF m.id IS NULL THEN RAISE EXCEPTION 'Movimentação não encontrada'; END IF;
  IF m.kind <> 'saida' OR m.order_id IS NOT NULL THEN RAISE EXCEPTION 'Só é possível desfazer saídas'; END IF;
  IF m.reversed_at IS NOT NULL THEN RAISE EXCEPTION 'Esta saída já foi desfeita'; END IF;
  IF NOT public.is_admin() AND m.created_at < now() - interval '48 hours' THEN RAISE EXCEPTION 'Prazo de 48h para desfazer já passou'; END IF;
  INSERT INTO public.stock_movements (product_id, kind, modality, client_id, quantity, note, created_by)
  VALUES (m.product_id, 'entrada', m.modality, m.client_id, m.quantity,
          'Saída desfeita (' || to_char(m.created_at AT TIME ZONE 'America/Sao_Paulo', 'DD/MM/YYYY HH24:MI') || ')', auth.uid());
  UPDATE public.stock_movements SET reversed_at = now() WHERE id = m.id;
END $$;

GRANT EXECUTE ON FUNCTION public.undo_stock_exit(uuid) TO authenticated;