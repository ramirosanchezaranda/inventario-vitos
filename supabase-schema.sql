-- Crear tabla de gustos/sabores
CREATE TABLE IF NOT EXISTS flavors (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  plu TEXT,
  price_per_kg INTEGER,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Crear índices para flavors
CREATE INDEX IF NOT EXISTS idx_flavors_plu ON flavors(plu);
CREATE INDEX IF NOT EXISTS idx_flavors_sort_order ON flavors(sort_order);

-- Crear tabla de movimientos
CREATE TABLE IF NOT EXISTS movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  flow TEXT NOT NULL CHECK (flow IN ('in', 'out')),
  flavor_name TEXT NOT NULL,
  barcode TEXT NOT NULL,
  raw TEXT NOT NULL,
  weight_kg NUMERIC(10, 3),
  price_per_kg INTEGER,
  total INTEGER,
  status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'void', 'corrected'))
);

-- Crear índices para movements
CREATE INDEX IF NOT EXISTS idx_movements_created_at ON movements(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_flow_created_at ON movements(flow, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_movements_barcode ON movements(barcode);
CREATE INDEX IF NOT EXISTS idx_movements_flavor_name ON movements(flavor_name);

-- Crear tabla de clientes
CREATE TABLE IF NOT EXISTS clients (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Crear tabla de movimientos de clientes (salidas por cliente)
CREATE TABLE IF NOT EXISTS client_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  flow TEXT NOT NULL DEFAULT 'out' CHECK (flow IN ('in', 'out')),
  flavor_name TEXT NOT NULL,
  barcode TEXT NOT NULL,
  raw TEXT NOT NULL,
  weight_kg NUMERIC(10, 3),
  price_per_kg INTEGER,
  total INTEGER,
  status TEXT NOT NULL DEFAULT 'ok' CHECK (status IN ('ok', 'void', 'corrected'))
);

-- Crear índices para clients
CREATE INDEX IF NOT EXISTS idx_clients_name ON clients(name);

-- Crear índices para client_movements
CREATE INDEX IF NOT EXISTS idx_client_movements_client_id ON client_movements(client_id);
CREATE INDEX IF NOT EXISTS idx_client_movements_created_at ON client_movements(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_client_movements_flavor_name ON client_movements(flavor_name);

-- Habilitar Row Level Security (RLS) - Opcional pero recomendado
ALTER TABLE flavors ENABLE ROW LEVEL SECURITY;
ALTER TABLE movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE clients ENABLE ROW LEVEL SECURITY;
ALTER TABLE client_movements ENABLE ROW LEVEL SECURITY;

-- Políticas de acceso público (ajusta según tus necesidades de seguridad)
CREATE POLICY "Permitir lectura pública de flavors" ON flavors
  FOR SELECT USING (true);

CREATE POLICY "Permitir inserción pública de flavors" ON flavors
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Permitir actualización pública de flavors" ON flavors
  FOR UPDATE USING (true);

CREATE POLICY "Permitir lectura pública de movements" ON movements
  FOR SELECT USING (true);

CREATE POLICY "Permitir inserción pública de movements" ON movements
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Permitir actualización pública de movements" ON movements
  FOR UPDATE USING (true);

CREATE POLICY "Permitir eliminación pública de movements" ON movements
  FOR DELETE USING (true);

CREATE POLICY "Permitir lectura pública de clients" ON clients
  FOR SELECT USING (true);

CREATE POLICY "Permitir inserción pública de clients" ON clients
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Permitir actualización pública de clients" ON clients
  FOR UPDATE USING (true);

CREATE POLICY "Permitir eliminación pública de clients" ON clients
  FOR DELETE USING (true);

CREATE POLICY "Permitir lectura pública de client_movements" ON client_movements
  FOR SELECT USING (true);

CREATE POLICY "Permitir inserción pública de client_movements" ON client_movements
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Permitir actualización pública de client_movements" ON client_movements
  FOR UPDATE USING (true);

CREATE POLICY "Permitir eliminación pública de client_movements" ON client_movements
  FOR DELETE USING (true);
-- Crear tabla de auditoría de exportaciones de PDF
CREATE TABLE IF NOT EXISTS pdf_exports_audit (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  client_id UUID NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
  exported_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  exported_movements JSONB NOT NULL,
  deleted_inflows JSONB NOT NULL,
  revertible BOOLEAN NOT NULL DEFAULT true
);

-- Crear índices para auditoría
CREATE INDEX IF NOT EXISTS idx_pdf_exports_client_id ON pdf_exports_audit(client_id);
CREATE INDEX IF NOT EXISTS idx_pdf_exports_exported_at ON pdf_exports_audit(exported_at DESC);

-- Habilitar RLS para auditoría
ALTER TABLE pdf_exports_audit ENABLE ROW LEVEL SECURITY;

-- Políticas de acceso para auditoría
CREATE POLICY "Permitir lectura pública de pdf_exports_audit" ON pdf_exports_audit
  FOR SELECT USING (true);

CREATE POLICY "Permitir inserción pública de pdf_exports_audit" ON pdf_exports_audit
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Permitir actualización pública de pdf_exports_audit" ON pdf_exports_audit
  FOR UPDATE USING (true);

CREATE POLICY "Permitir eliminación pública de pdf_exports_audit" ON pdf_exports_audit
  FOR DELETE USING (true);