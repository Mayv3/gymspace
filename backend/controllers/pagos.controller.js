import {
    getPagosFromSheet,
    appendPagoToSheet,
    appendPagosLoteToSheet,
    appendDeudaToSheet,
    getDeudasByIDs,
    updateDeudaByID,
    updatePagoByID,
    deletePagoByID,
    getAlumnosFromSheet,
    getAlumnoByDNI,
    getPlanesFromSheet,
    updateAlumnoByDNI,
    appendRegistroPuntoToSheet
} from '../services/googleSheets.js';
import supabase from '../db/supabase.js';
import { randomUUID } from 'node:crypto';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat.js';
import "dayjs/locale/es.js";

dayjs.locale("es");
dayjs.extend(customParseFormat);

// Alumno de prueba: nunca se le suman puntos/coins. NO BORRAR (dni 7777777).
const DNI_PRUEBA = "7777777";

function formatFechaDB(dateStr) {
    if (!dateStr) return "";
    if (dateStr.includes("-")) {
        const [year, month, day] = dateStr.split("-");
        return `${parseInt(day)}/${parseInt(month)}/${year}`;
    }
    return dateStr;
}

export const getPagosPorDNI = async (req, res) => {
    try {
        const dni = req.params.dni;
        const pagos = await getPagosFromSheet();
        const pagosFiltrados = pagos.filter(pago => pago['Socio DNI'] === dni);
        res.json(pagosFiltrados);
    } catch (error) {
        console.error('Error al obtener pagos:', error);
        res.status(500).json({ message: 'Error al obtener los pagos' });
    }
};

export const getTodosLosPagos = async (req, res) => {
    try {
        const pagos = await getPagosFromSheet();
        res.json(pagos);
    } catch (error) {
        console.error('Error al obtener todos los pagos:', error);
        res.status(500).json({ message: 'Error al obtener los pagos' });
    }
};

export const getPagosPorMes = async (req, res) => {
    try {
        const numeroMes = parseInt(req.params.numeroMes); // 1 a 12

        if (isNaN(numeroMes) || numeroMes < 1 || numeroMes > 12) {
            return res.status(400).json({ message: 'Mes inválido (1 a 12)' });
        }

        const pagos = await getPagosFromSheet();

        const pagosFiltrados = pagos.filter(pago => {
            const fechaPago = dayjs(pago['Fecha de Pago']);
            return fechaPago.isValid() && fechaPago.month() + 1 === numeroMes;
        });

        res.json(pagosFiltrados);
    } catch (error) {
        console.error('Error al obtener pagos por mes:', error);
        res.status(500).json({ message: 'Error al obtener los pagos por mes' });
    }
};

export const getFacturacionPorMes = async (req, res) => {
    try {
        const numeroMes = parseInt(req.params.numeroMes);
        if (isNaN(numeroMes) || numeroMes < 1 || numeroMes > 12) {
            return res.status(400).json({ message: 'Mes inválido (1 a 12)' });
        }

        const pagos = await getPagosFromSheet();

        const total = pagos.reduce((acc, pago) => {
            const fecha = dayjs(pago['Fecha de Pago']);
            const monto = parseFloat(pago.Monto || '0');

            if (fecha.isValid() && fecha.month() + 1 === numeroMes) {
                return acc + monto;
            }

            return acc;
        }, 0);

        res.json({ mes: numeroMes, totalFacturado: total });
    } catch (error) {
        console.error('Error en facturación mensual:', error);
        res.status(500).json({ message: 'Error al calcular la facturación mensual' });
    }
};

export const getFacturacionPorMetodo = async (req, res) => {
    try {
        const pagos = await getPagosFromSheet();

        const agrupado = pagos.reduce((acc, pago) => {
            const metodo = pago['Método de Pago'] || 'Desconocido';
            const monto = parseFloat(pago.Monto || '0');

            if (!acc[metodo]) acc[metodo] = 0;
            acc[metodo] += monto;

            return acc;
        }, {});

        res.json(agrupado);
    } catch (error) {
        console.error('Error en facturación por método:', error);
        res.status(500).json({ message: 'Error al calcular la facturación por método de pago' });
    }
};

export const getFacturacionPorMetodoYMes = async (req, res) => {
    try {
        const numeroMes = parseInt(req.params.numeroMes);
        if (isNaN(numeroMes) || numeroMes < 1 || numeroMes > 12) {
            return res.status(400).json({ message: 'Mes inválido (1 a 12)' });
        }

        const pagos = await getPagosFromSheet();

        const agrupado = pagos.reduce((acc, pago) => {
            const metodo = pago['Método de Pago'] || 'Desconocido';
            const monto = parseFloat(pago.Monto || '0');
            const fecha = dayjs(pago['Fecha de Pago']);

            if (fecha.isValid() && fecha.month() + 1 === numeroMes) {
                if (!acc[metodo]) acc[metodo] = 0;
                acc[metodo] += monto;
            }

            return acc;
        }, {});

        res.json({
            mes: numeroMes,
            facturacion: agrupado
        });
    } catch (error) {
        console.error('Error en facturación por método y mes:', error);
        res.status(500).json({ message: 'Error al calcular la facturación por método y mes' });
    }
};

export const getPagosPorFechaYTurno = async (req, res) => {
    try {
        const { dia, mes, anio, turno } = req.params;
        const fechaBuscada = `${parseInt(dia)}/${parseInt(mes)}/${anio}`;
        const turnoBuscado = turno.toLowerCase();

        const pagos = await getPagosFromSheet();

        const pagosFiltrados = pagos.filter(pago => {
            const fechaPago = dayjs(pago['Fecha_de_Pago'], 'D/M/YYYY').format('D/M/YYYY');

            return fechaPago === fechaBuscada &&
                pago.Turno?.toLowerCase() === turnoBuscado;
        });

        res.json(pagosFiltrados);
    } catch (error) {
        console.error('Error:', error);
        res.status(500).json({ message: 'Error al filtrar pagos' });
    }
};

export const getPagos = async (req, res) => {
    try {
        const { dia, mes, anio, turno } = req.query;

        let query = supabase
            .from("pagos")
            .select("*")
            .order("fecha_de_pago", { ascending: false })
            .order("hora", { ascending: false });

        if (anio) {
            const year = parseInt(anio, 10);
            if (mes) {
                const month = parseInt(mes, 10);
                const paddedMonth = String(month).padStart(2, '0');
                if (dia) {
                    const day = parseInt(dia, 10);
                    const dateStr = `${year}-${paddedMonth}-${String(day).padStart(2, '0')}`;
                    query = query.eq("fecha_de_pago", dateStr);
                } else {
                    const daysInMonth = new Date(year, month, 0).getDate();
                    const startDate = `${year}-${paddedMonth}-01`;
                    const endDate = `${year}-${paddedMonth}-${String(daysInMonth).padStart(2, '0')}`;
                    query = query.gte("fecha_de_pago", startDate).lte("fecha_de_pago", endDate);
                }
            } else {
                query = query
                    .gte("fecha_de_pago", `${year}-01-01`)
                    .lte("fecha_de_pago", `${year}-12-31`);
            }
        }

        const turnoParam = turno?.toLowerCase();
        if (turnoParam && turnoParam !== 'todos') {
            query = query.eq("turno", turnoParam);
        }

        const { data, error } = await query;
        if (error) throw error;

        const pagosFiltrados = data.map((pago) => ({
            ID: String(pago.id),
            "Socio DNI": pago.socio_dni || "",
            Nombre: pago.nombre || "",
            Monto: String(pago.monto || ""),
            Metodo_de_Pago: pago.metodo_de_pago || "",
            Fecha_de_Pago: formatFechaDB(pago.fecha_de_pago),
            Fecha_de_Vencimiento: formatFechaDB(pago.fecha_de_vencimiento),
            Responsable: pago.responsable || "",
            Turno: pago.turno || "",
            Hora: pago.hora || "",
            Tipo: pago.tipo || "",
            Ultimo_Plan: pago.ultimo_plan || "",
        }));

        res.json(pagosFiltrados);
    } catch (error) {
        console.error('Error al filtrar pagos:', error);
        res.status(500).json({ message: 'Error al filtrar pagos' });
    }
}

// Ventas de productos y servicios agrupadas por ítem (solo lectura).
// GET /api/pagos/items?anio=2026[&mes=11][&tipo=PRODUCTO|SERVICIO]
export const getVentasPorItem = async (req, res) => {
    try {
        const year = parseInt(req.query.anio, 10) || new Date().getFullYear();
        const month = req.query.mes ? parseInt(req.query.mes, 10) : null;
        const tipoParam = (req.query.tipo || '').toUpperCase();

        const pad = (n) => String(n).padStart(2, '0');
        const desde = month ? `${year}-${pad(month)}-01` : `${year}-01-01`;
        const hasta = month
            ? `${year}-${pad(month)}-${pad(new Date(year, month, 0).getDate())}`
            : `${year}-12-31`;

        const tipoFiltro = ['PRODUCTO', 'SERVICIO'].includes(tipoParam)
            ? `tipo.ilike.${tipoParam}`
            : 'tipo.ilike.producto,tipo.ilike.servicio';

        // Supabase corta en 1000 filas por request: se pagina.
        const filas = [];
        const PAGE = 1000;
        for (let from = 0; ; from += PAGE) {
            const { data, error } = await supabase
                .from('pagos')
                .select('tipo, ultimo_plan, monto')
                .or(tipoFiltro)
                .gte('fecha_de_pago', desde)
                .lte('fecha_de_pago', hasta)
                .order('id', { ascending: true })
                .range(from, from + PAGE - 1);
            if (error) throw error;
            filas.push(...data);
            if (data.length < PAGE) break;
        }

        const agrupado = {};
        for (const f of filas) {
            const tipo = (f.tipo || '').trim().toUpperCase();
            const item = (f.ultimo_plan || '').trim() || 'Sin nombre';
            const key = `${tipo}__${item.toUpperCase()}`;
            if (!agrupado[key]) agrupado[key] = { tipo, item, cantidad: 0, total: 0 };
            agrupado[key].cantidad += 1;
            agrupado[key].total += parseFloat(f.monto || '0') || 0;
        }

        res.json(Object.values(agrupado).sort((a, b) => b.total - a.total));
    } catch (error) {
        console.error('Error en getVentasPorItem:', error);
        res.status(500).json({ message: 'Error al obtener ventas por ítem' });
    }
};

export const getPagosFiltrados = async (req, res) => {
    try {
        const { fecha, tipo } = req.query;

        const pagos = await getPagosFromSheet();

        const filtrados = pagos.filter(pago => {
            const coincideFecha = fecha ? pago['Fecha de Pago'] === fecha : true;
            const coincideTipo = tipo ? (pago.Tipo || '').toLowerCase() === tipo.toLowerCase() : true;
            return coincideFecha && coincideTipo;
        });

        res.json(filtrados);
    } catch (error) {
        console.error('Error al filtrar pagos:', error);
        res.status(500).json({ message: 'Error al filtrar pagos' });
    }
};

export const getFacturacionPorTipoYMes = async (req, res) => {
    try {
        const { mes, anio } = req.params;
        const pagos = await getPagosFromSheet();

        const totalesPorTipo = {};
        let totalGeneral = 0;

        for (const pago of pagos) {
            const fecha = dayjs(pago.Fecha_de_Pago, ['D/M/YYYY', 'DD/MM/YYYY'], true);
            if (!fecha.isValid()) continue;

            if (fecha.month() + 1 !== parseInt(mes) || fecha.year() !== parseInt(anio)) continue;

            const tipo = pago.Tipo?.trim().toUpperCase() || "OTRO";
            const monto = parseFloat(pago.Monto) || 0;

            if (!totalesPorTipo[tipo]) {
                totalesPorTipo[tipo] = 0;
            }

            totalesPorTipo[tipo] += monto;
            totalGeneral += monto;
        }
        const nombreMes = dayjs(`${anio}-${mes}-01`).format('MMMM');

        res.json({
            mes: nombreMes.charAt(0).toUpperCase() + nombreMes.slice(1),
            anio: parseInt(anio),
            totales: totalesPorTipo,
            totalGeneral: +totalGeneral.toFixed(2)
        });
    } catch (error) {
        console.error("Error al calcular facturación por tipo:", error);
        res.status(500).json({ message: "Error interno del servidor" });
    }
};

export const getFacturacionAnual = async (req, res) => {
    try {
        const anio = parseInt(req.query.anio)

        if (isNaN(anio)) {
            return res.status(400).json({ message: 'Año inválido' })
        }

        const pagos = await getPagosFromSheet()

        const meses = Array.from({ length: 12 }, (_, i) => ({
            mes: dayjs(`${anio}-${i + 1}-01`).format('MMMM'),
            gimnasio: 0,
            clase: 0,
        }))

        for (const pago of pagos) {
            const fecha = dayjs(pago.Fecha_de_Pago, ['D/M/YYYY', 'DD/MM/YYYY'], true)
            if (!fecha.isValid()) continue

            if (fecha.year() !== anio) continue

            const mesIndex = fecha.month();
            const tipo = (pago.Tipo || "").toUpperCase().trim()
            const monto = parseFloat(pago.Monto) || 0

            console.log(`Tipo leído: "${tipo}" | Monto: ${monto}`);

            if (["GIMNASIO", "DEUDA GIMNASIO"].includes(tipo)) {
                meses[mesIndex].gimnasio += monto;
                console.log(`Monto gimnasio: ${monto}`)
            }

            if (["CLASE", "DEUDA CLASES"].includes(tipo)) {
                meses[mesIndex].clase += monto;
                console.log(`Monto clases: ${monto}`)
            }
        }

        res.json(meses)
    } catch (error) {
        console.error('Error en facturación anual:', error)
        res.status(500).json({ message: 'Error interno del servidor' })
    }
}

export const getPagosUltimaSemana = async (req, res) => {
    try {
        const { fecha } = req.query;
        if (!fecha) return res.status(400).json({ message: "Fecha requerida" });

        const fechaFin = dayjs(fecha);
        const fechaInicio = fechaFin.subtract(7, "day");

        const pagos = await getPagosFromSheet();

        const filtrados = pagos.filter(pago => {
            const fechaPago = dayjs(pago['Fecha_de_Pago'], ['D/M/YYYY', 'DD/MM/YYYY']);
            return fechaPago.isValid() &&
                fechaPago.isAfter(fechaInicio) &&
                fechaPago.isBefore(fechaFin.add(1, "day"));
        });

        res.json(filtrados);
    } catch (error) {
        console.error("Error al obtener pagos de la última semana:", error);
        res.status(500).json({ message: "Error interno del servidor" });
    }
};

// POST

export async function obtenerCoinsPorPlan() {
    const planes = await getPlanesFromSheet();

    const coinsPorPlan = {};

    planes.forEach(plan => {
        const coins = parseInt(plan.Coins, 10) || 0;
        coinsPorPlan[plan['Plan o Producto']] = coins;
    });

    return coinsPorPlan;
}

const calcularCoinsPorPago = (alumno, pago, coinsPorPlan) => {
    let coins = 0;

    const coinsPlan = coinsPorPlan[pago['Ultimo_Plan']] || 0;
    coins += coinsPlan;

    const fechaInicio = dayjs(alumno['Fecha_inicio'], ['D/M/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD']);
    const fechaPago = dayjs(pago['Fecha de Pago'], ['D/M/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD']);
    const fechaVencimiento = dayjs(alumno['Fecha_vencimiento'], ['D/M/YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD']);
    const hoy = dayjs();

    const antiguedad = hoy.diff(fechaInicio, 'year');
    const pagoAntesVencimiento = fechaPago.isBefore(fechaVencimiento);

    let coinsAntiguedad = 0;
    let coinsPagoAnticipado = 0;

    if (["GIMNASIO", "CLASE"].includes(pago['Tipo'])) {
        if (antiguedad >= 1) {
            coinsAntiguedad = 100;
            coins += coinsAntiguedad;
        }

        if (pagoAntesVencimiento) {
            coinsPagoAnticipado = 100;
            coins += coinsPagoAnticipado;
        }
    }

    return coins;
};

export const addPago = async (req, res) => {
  try {
    const pago = req.body;

    if (
      !pago["Socio DNI"] ||
      !pago.Nombre ||
      !pago.Monto ||
      !pago["Fecha de Pago"] ||
      !pago["Fecha de Vencimiento"] ||
      !pago["Ultimo_Plan"]
    ) {
      return res.status(400).json({ message: "Faltan campos obligatorios" });
    }

    // A) Insertar pago + leer alumno (por DNI, no toda la tabla) + planes EN PARALELO
    const [nuevoPago, alumno, coinsPorPlan] = await Promise.all([
      appendPagoToSheet(pago),
      getAlumnoByDNI(pago["Socio DNI"]),
      obtenerCoinsPorPlan(),
    ]);

    if (!alumno) {
      // El pago ya quedó guardado; solo no se pudieron actualizar coins/plan.
      return res.status(201).json({
        message: "Pago registrado. Alumno no encontrado para actualizar coins/plan.",
        coinsSumados: 0,
      });
    }

    const coinsDelPlan = coinsPorPlan[pago["Ultimo_Plan"]] ?? 0;
    const esGymOClase =
      pago.Tipo?.toUpperCase() === "GIMNASIO" ||
      pago.Tipo?.toUpperCase() === "CLASE";
    const esAlumnoPrueba = String(pago["Socio DNI"]) === DNI_PRUEBA;

    let coinsASumar = 0;
    if (esAlumnoPrueba) {
      // Regla: el alumno de prueba nunca acumula puntos.
      coinsASumar = 0;
    } else if (esGymOClase) {
      coinsASumar = calcularCoinsPorPago(alumno, pago, coinsPorPlan);
    } else {
      coinsASumar = Number(coinsDelPlan);
    }

    const gymCoinsActuales = parseInt(alumno["GymCoins"] || "0", 10);
    const gymCoinsNuevos = gymCoinsActuales + coinsASumar;

    // B) Un solo UPDATE del alumno: coins + (si aplica) plan/fecha/clases.
    // Esto reemplaza el PUT /api/alumnos separado que hacía el frontend.
    const alumnoPatch = { gymcoins: gymCoinsNuevos };
    if (esGymOClase) {
      alumnoPatch.Plan = pago["Ultimo_Plan"] || "";
      if (pago["Fecha de Vencimiento"]) {
        alumnoPatch.Fecha_vencimiento = pago["Fecha de Vencimiento"];
      }
      if (pago["Clases_pagadas"] !== undefined) {
        alumnoPatch.Clases_pagadas = pago["Clases_pagadas"];
      }
      alumnoPatch.Clases_realizadas = 0;
    }

    await updateAlumnoByDNI(alumno.DNI, alumnoPatch);

    // Responder ya. El registro de puntos es secundario.
    res.status(201).json({
      message: "Pago registrado correctamente y coins actualizados",
      coinsSumados: coinsASumar,
      coinsTotales: gymCoinsNuevos,
    });

    // D) Registro de puntos en background (fire-and-forget). No bloquea la respuesta.
    if (coinsASumar > 0) {
      appendRegistroPuntoToSheet({
        DNI: pago["Socio DNI"],
        Nombre: pago.Nombre,
        Puntos: coinsASumar,
        Motivo: `Pago del plan ${pago["Ultimo_Plan"]}`,
        Responsable: pago.Responsable,
        PagoID: String(nuevoPago.id),
      }).catch((err) =>
        console.error("Error al registrar puntos (background):", err)
      );
    }

    return;
  } catch (error) {
    console.error("Error al registrar pago:", error);
    res.status(500).json({ message: "Error al registrar el pago" });
  }
};


// POST /api/pagos/lote: un pago con varios ítems (ej. pase libre + Powerade + barrita).
// Se guarda una fila por unidad, igual que si se hubieran cargado por separado, así las
// estadísticas por Tipo, la caja y las ventas por ítem no cambian. Cada ítem trae su propio
// método de pago (puede pagar una parte en efectivo y otra por MP).
// A diferencia de mandar N POST /api/pagos en paralelo, acá los coins se suman en UN solo
// update del alumno: con varios POST simultáneos uno pisaba el saldo del otro.
export const addPagosLote = async (req, res) => {
  try {
    const { items, ...base } = req.body || {};

    if (
      !base["Socio DNI"] ||
      !base.Nombre ||
      !base["Fecha de Pago"] ||
      !base["Fecha de Vencimiento"]
    ) {
      return res.status(400).json({ message: "Faltan campos obligatorios" });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ message: "El pago no tiene ítems" });
    }

    const esPlan = (tipo) => ["GIMNASIO", "CLASE"].includes(String(tipo || "").toUpperCase());

    for (const item of items) {
      const monto = Number(item.Monto);
      const cantidad = Number(item.Cantidad ?? 1);
      if (!item.Ultimo_Plan || !item["Método de Pago"] || !(monto > 0)) {
        return res.status(400).json({ message: "Cada ítem necesita nombre, método y un monto mayor a 0" });
      }
      if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 50) {
        return res.status(400).json({ message: "Cantidad inválida" });
      }
    }

    const planes = items.filter((i) => esPlan(i.Tipo));
    if (planes.length > 1 || planes.some((p) => Number(p.Cantidad ?? 1) !== 1)) {
      return res.status(400).json({ message: "Solo puede haber un plan de gimnasio o clase por pago" });
    }

    // Cobro de deudas existentes: el ítem trae DeudaID. Se valida todo ANTES de guardar nada.
    const itemsDeuda = items.filter((i) => i.DeudaID);
    if (itemsDeuda.length) {
      const ids = itemsDeuda.map((i) => String(i.DeudaID));
      if (new Set(ids).size !== ids.length) {
        return res.status(400).json({ message: "La misma deuda está dos veces en el pago" });
      }
      const deudas = await getDeudasByIDs(ids);
      for (const item of itemsDeuda) {
        const deuda = deudas.find((d) => d.ID === String(item.DeudaID));
        const valida =
          deuda &&
          deuda.DNI === String(base["Socio DNI"]) &&
          deuda.Tipo === "El alumno le debe al gimnasio" &&
          deuda.Estado === "No pagado" &&
          Number(deuda.Monto) === Number(item.Monto) &&
          Number(item.Cantidad ?? 1) === 1;
        if (!valida) {
          return res.status(400).json({ message: "Una de las deudas ya no está pendiente o cambió. Volvé a elegir al socio." });
        }
      }
    }

    // Pago parcial: el socio queda debiendo `Deuda.Monto` del ítem `Deuda.Item`.
    // Esa unidad se guarda por lo que realmente pagó y se crea la deuda por el saldo.
    const saldo = base.Deuda ? Number(base.Deuda.Monto) : 0;
    const itemSaldo = base.Deuda ? items[Number(base.Deuda.Item)] : null;
    if (base.Deuda) {
      if (!itemSaldo || itemSaldo.DeudaID || !(saldo > 0) || saldo >= Number(itemSaldo.Monto) || !String(base.Deuda.Motivo || "").trim()) {
        return res.status(400).json({ message: "El saldo que queda debiendo tiene que ser mayor a $0, menor al precio del ítem y llevar un motivo" });
      }
    }
    const { Deuda: _deuda, ...baseFila } = base;

    // Plan pagado con dos métodos (mitad efectivo, mitad MP): `Division` es la parte que va
    // por el otro método. Se guarda como una segunda fila del mismo plan, sin coins, para que
    // la caja de cada método cuadre; plan, vencimiento y coins se aplican una sola vez.
    for (const item of items) {
      if (!item.Division) continue;
      const parte = Number(item.Division.Monto);
      const resto = Number(item.Monto) - parte - (itemSaldo === item ? saldo : 0);
      const metodoParte = item.Division["Método de Pago"];
      if (
        !esPlan(item.Tipo) ||
        !(parte > 0) ||
        !(resto > 0) ||
        !metodoParte ||
        metodoParte === item["Método de Pago"]
      ) {
        return res.status(400).json({ message: "La división del pago tiene que ser de un plan, con otro método y por un monto menor al precio" });
      }
    }

    // Una fila por unidad: 2 Powerade = 2 filas, como cuando se cargaban de a una.
    const filas = items.flatMap((item) => {
      const parte = item.Division ? Number(item.Division.Monto) : 0;
      const unidades = Array.from({ length: Number(item.Cantidad ?? 1) }, (_, unidad) => ({
        ...baseFila,
        // El vencimiento elegido para el plan no se copia a los productos: cada ítem trae el suyo.
        "Fecha de Vencimiento": item["Fecha de Vencimiento"] || base["Fecha de Vencimiento"],
        Monto: unidad === 0 && (itemSaldo === item || parte)
          ? String(Number(item.Monto) - (itemSaldo === item ? saldo : 0) - parte)
          : item.Monto,
        "Método de Pago": item["Método de Pago"],
        Tipo: item.Tipo || "",
        Ultimo_Plan: item.Ultimo_Plan,
        Clases_pagadas: item.Clases_pagadas,
      }));
      if (parte) {
        unidades.push({
          ...unidades[0],
          Monto: String(parte),
          "Método de Pago": item.Division["Método de Pago"],
          _sinCoins: true, // misma compra: los coins ya los suma la primera fila
        });
      }
      return unidades;
    });

    const operacionId = randomUUID();

    const [guardados, alumno, coinsPorPlan] = await Promise.all([
      appendPagosLoteToSheet(filas, operacionId),
      getAlumnoByDNI(base["Socio DNI"]),
      obtenerCoinsPorPlan(),
    ]);

    // Deudas: los pagos ya están guardados. Si algo de esto falla no se deshace el pago:
    // se avisa para que lo corrijan a mano en Deudas.
    const avisos = [];
    for (const item of itemsDeuda) {
      try {
        await updateDeudaByID(String(item.DeudaID), { Estado: "Pagado" });
      } catch (err) {
        console.error("Error al marcar deuda como pagada:", err);
        avisos.push(`El pago se guardó, pero no se pudo marcar como pagada la deuda de $${item.Monto}. Marcala a mano en Deudas.`);
      }
    }
    let deudaCreada = null;
    if (base.Deuda) {
      try {
        deudaCreada = await appendDeudaToSheet({
          DNI: base["Socio DNI"],
          Nombre: base.Nombre,
          Tipo: "El alumno le debe al gimnasio",
          Monto: saldo,
          Motivo: String(base.Deuda.Motivo).trim(),
          Fecha: dayjs().format("DD/MM/YYYY"),
          Estado: "No pagado",
          Responsable: base.Responsable,
        });
      } catch (err) {
        console.error("Error al crear la deuda del saldo:", err);
        avisos.push(`El pago se guardó, pero no se pudo crear la deuda de $${saldo}. Cargala a mano en Deudas.`);
      }
    }

    if (!alumno) {
      return res.status(201).json({
        message: "Pago registrado. Alumno no encontrado para actualizar coins/plan.",
        operacionId,
        coinsSumados: 0,
        avisos,
      });
    }

    const esAlumnoPrueba = String(base["Socio DNI"]) === DNI_PRUEBA;

    // Coins por fila, con las mismas reglas que addPago.
    const coinsPorFila = guardados.map((pago) =>
      esAlumnoPrueba || pago._sinCoins
        ? 0
        : esPlan(pago.Tipo)
          ? calcularCoinsPorPago(alumno, pago, coinsPorPlan)
          : Number(coinsPorPlan[pago.Ultimo_Plan] ?? 0)
    );
    const coinsASumar = coinsPorFila.reduce((a, b) => a + b, 0);

    const gymCoinsNuevos = parseInt(alumno["GymCoins"] || "0", 10) + coinsASumar;

    const alumnoPatch = { gymcoins: gymCoinsNuevos };
    const plan = guardados.find((p) => esPlan(p.Tipo));
    if (plan) {
      alumnoPatch.Plan = plan.Ultimo_Plan || "";
      alumnoPatch.Fecha_vencimiento = plan["Fecha de Vencimiento"];
      if (plan.Clases_pagadas !== undefined) {
        alumnoPatch.Clases_pagadas = plan.Clases_pagadas;
      }
      alumnoPatch.Clases_realizadas = 0;
    }

    await updateAlumnoByDNI(alumno.DNI, alumnoPatch);

    res.status(201).json({
      message: "Pago registrado correctamente y coins actualizados",
      operacionId,
      pagos: guardados.length,
      coinsSumados: coinsASumar,
      coinsTotales: gymCoinsNuevos,
      deudaCreada: deudaCreada?.ID ?? null,
      deudasPagadas: itemsDeuda.length,
      avisos,
    });

    // Un registro de puntos por fila, con su PagoID: así borrar un ítem descuenta solo sus puntos.
    guardados.forEach((pago, i) => {
      if (coinsPorFila[i] <= 0) return;
      appendRegistroPuntoToSheet({
        DNI: base["Socio DNI"],
        Nombre: base.Nombre,
        Puntos: coinsPorFila[i],
        Motivo: `Pago del plan ${pago.Ultimo_Plan}`,
        Responsable: base.Responsable,
        PagoID: String(pago.id),
      }).catch((err) =>
        console.error("Error al registrar puntos (background):", err)
      );
    });
  } catch (error) {
    console.error("Error al registrar pago en lote:", error);
    res.status(500).json({ message: "Error al registrar el pago" });
  }
};


// PUT

export const updatePago = async (req, res) => {
    try {
        const id = req.params.id;
        const nuevosDatos = req.body;

        const actualizado = await updatePagoByID(id, nuevosDatos);

        if (!actualizado) {
            return res.status(404).json({ message: 'Pago no encontrado' });
        }

        res.json({ message: 'Pago actualizado correctamente' });
    } catch (error) {
        console.error('Error al actualizar pago:', error);
        res.status(500).json({ message: 'Error al actualizar el pago' });
    }
};

// DELETE

export const deletePago = async (req, res) => {
    try {
        const id = req.params.id;

        const eliminado = await deletePagoByID(id);

        if (!eliminado) {
            return res.status(404).json({ message: 'Pago no encontrado' });
        }

        res.json({ message: 'Pago eliminado correctamente' });
    } catch (error) {
        console.error('Error al eliminar pago:', error);
        res.status(500).json({ message: 'Error al eliminar el pago' });
    }
};