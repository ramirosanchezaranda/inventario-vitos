// Script temporal para restaurar stock
// Ejecutar este código EN LA CONSOLA DEL NAVEGADOR (F12 → Console)
// Pegá todo el código y presioná Enter

import { supabase } from './src/lib/supabase';

async function restoreStock() {
  console.log('Iniciando restauración de stock...');
  
  // Obtener el stock actual para ver qué está en negativo
  const { data: allIn } = await supabase
    .from('movements')
    .select('*')
    .eq('flow', 'in')
    .eq('status', 'ok');

  const { data: allOut } = await supabase
    .from('movements')
    .select('*')
    .eq('flow', 'out')
    .eq('status', 'ok');

  const { data: clientOut } = await supabase
    .from('client_movements')
    .select('*')
    .eq('flow', 'out');

  // Calcular stock por gusto
  const stockMap = new Map();
  
  (allIn || []).forEach(m => {
    const count = stockMap.get(m.flavor_name) || { in: 0, out: 0 };
    count.in += 1;
    stockMap.set(m.flavor_name, count);
  });
  
  (allOut || []).forEach(m => {
    const count = stockMap.get(m.flavor_name) || { in: 0, out: 0 };
    count.out += 1;
    stockMap.set(m.flavor_name, count);
  });
  
  (clientOut || []).forEach(m => {
    const count = stockMap.get(m.flavor_name) || { in: 0, out: 0 };
    count.out += 1;
    stockMap.set(m.flavor_name, count);
  });

  console.log('Stock actual:');
  let totalNeeded = 0;
  const negativeFlavors = [];
  
  for (const [flavor, counts] of stockMap.entries()) {
    const balance = counts.in - counts.out;
    console.log(`${flavor}: ${counts.in} in - ${counts.out} out = ${balance}`);
    if (balance < 0) {
      negativeFlavors.push({ flavor, needed: Math.abs(balance) });
      totalNeeded += Math.abs(balance);
    }
  }

  if (negativeFlavors.length === 0) {
    console.log('✓ No hay gustos en negativo');
    return;
  }

  console.log(`\nGustos a restaurar: ${negativeFlavors.length}`);
  console.log(`Total baldes a agregar: ${totalNeeded}`);
  
  // Confirmar
  if (!confirm(`¿Agregar ${totalNeeded} baldes de entrada para restaurar el stock?`)) {
    console.log('Cancelado');
    return;
  }

  // Agregar movimientos de entrada para cada gusto en negativo
  for (const { flavor, needed } of negativeFlavors) {
    console.log(`Agregando ${needed} baldes de ${flavor}...`);
    
    // Obtener el precio del gusto
    const { data: flavorData } = await supabase
      .from('flavors')
      .select('*')
      .eq('name', flavor)
      .single();
    
    const pricePerKg = flavorData?.price_per_kg || 9500;
    const plu = flavorData?.plu || '000000';
    
    for (let i = 0; i < needed; i++) {
      const weightKg = 6.5; // Peso promedio
      const barcode = `2${plu.padStart(6, '0')}${String(Math.round(weightKg * 1000)).padStart(5, '0')}0`;
      
      await supabase.from('movements').insert({
        flow: 'in',
        flavor_name: flavor,
        barcode: barcode,
        raw: barcode,
        weight_kg: weightKg,
        price_per_kg: pricePerKg,
        total: Math.round(weightKg * pricePerKg),
        status: 'ok',
        created_at: new Date().toISOString()
      });
    }
    
    console.log(`✓ ${flavor} restaurado`);
  }

  console.log(`\n✓ Restauración completa. Se agregaron ${totalNeeded} baldes.`);
  console.log('Recargá la página para ver los cambios.');
}

// Ejecutar
restoreStock().catch(console.error);
