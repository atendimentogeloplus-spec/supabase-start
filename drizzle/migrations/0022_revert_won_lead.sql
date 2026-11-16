CREATE OR REPLACE FUNCTION public.revert_won_lead_check()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF OLD.client_id IS NOT NULL AND NEW.status IS DISTINCT FROM OLD.status
     AND EXISTS (SELECT 1 FROM kanban_columns WHERE key = OLD.status AND is_won)
     AND NOT EXISTS (SELECT 1 FROM kanban_columns WHERE key = NEW.status AND is_won) THEN
    IF EXISTS (SELECT 1 FROM stock_movements WHERE client_id = OLD.client_id) THEN
      RAISE EXCEPTION 'Este cliente já teve entrada de produto no estoque e não pode voltar a ser lead.';
    END IF;
    NEW.client_id := NULL;
    NEW.converted_at := NULL;
  END IF;
  RETURN NEW;
END $$;

CREATE OR REPLACE FUNCTION public.revert_won_lead_cleanup()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
BEGIN
  IF OLD.client_id IS NOT NULL AND NEW.client_id IS NULL
     AND EXISTS (SELECT 1 FROM kanban_columns WHERE key = OLD.status AND is_won) THEN
    UPDATE clients SET lead_id = NULL WHERE id = OLD.client_id;
    DELETE FROM clients WHERE id = OLD.client_id;
  END IF;
  RETURN NULL;
END $$;

CREATE TRIGGER trg_revert_won_lead BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.revert_won_lead_check();
CREATE TRIGGER trg_revert_won_lead_cleanup AFTER UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.revert_won_lead_cleanup();