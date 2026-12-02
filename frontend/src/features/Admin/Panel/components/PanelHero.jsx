import { Activity, FileText, Plus } from "lucide-react";
import { Button } from "@/shared/components/button";
import { Card } from "@/shared/components/card";

function HeroStat({ label, value }) {
  return (
    <div className="rounded-xl bg-white/15 p-3 backdrop-blur-sm sm:p-4">
      <p className="mb-1 text-sm text-white/90">{label}</p>
      <p className="text-2xl font-bold text-white">{value ?? "--"}</p>
    </div>
  );
}

/**
 * "Modulos cumpliendo meta" cuenta cuantos modulos ya estan en la banda
 * verde de eficiencia (>= 80%) -- el mismo umbral y los mismos datos del
 * semaforo de `EficienciaModulos`, asi el numero de aqui y el de ahi
 * siempre coinciden. Un modulo sin jornada abierta tiene eficiencia 0 y
 * nunca cuenta, sin necesidad de filtrarlo aparte.
 */
function contarModulosEnMeta(modules) {
  return modules.filter((modulo) => Number(modulo.eficiencia || 0) >= 80).length;
}

/**
 * Hero del panel: naranja (el de los botones, un poco mas oscuro para que
 * la letra blanca se lea), con el badge y los botones en marfil.
 */
export function PanelHero({ summary = {}, modules = [], onNavigate }) {
  const enMeta = contarModulosEnMeta(modules);

  return (
    <Card className="relative overflow-hidden bg-gradient-to-br from-banner-desde to-banner-hasta p-5 text-white sm:p-8">
      <div className="absolute right-0 top-0 -mr-32 -mt-32 h-64 w-64 rounded-full bg-white/10" />
      <div className="absolute bottom-0 left-0 -mb-24 -ml-24 h-48 w-48 rounded-full bg-ambar/20" />

      <div className="relative z-10">
        <div className="flex items-start justify-between">
          {/* `min-w-0`: sin el, el titulo largo no se parte y empuja todo fuera de la pantalla del celular. */}
          <div className="min-w-0 flex-1">
            <span className="mb-3 inline-flex items-center gap-2 rounded-full bg-marfil px-3 py-1.5 text-xs font-semibold text-marfil-letra">
              <Activity className="h-4 w-4" />
              Sistema en Tiempo Real
            </span>
            <h2 className="mb-2 text-2xl font-bold sm:text-3xl">Bienvenido al Sistema de Gestión de Producción</h2>
            <p className="mb-6 text-base text-white/90 sm:text-lg">
              Monitorea, controla y optimiza tu producción textil en tiempo real
            </p>

            <div className="mb-6 grid grid-cols-2 gap-3 sm:gap-6">
              <HeroStat label="Órdenes en Proceso" value={summary.ordenes_en_proceso} />
              <HeroStat label="Módulos Cumpliendo Meta" value={enMeta} />
            </div>

            <div className="flex flex-wrap gap-3 sm:gap-4">
              <Button
                onClick={() => onNavigate?.("captura")}
                className="bg-marfil text-marfil-letra hover:bg-white"
              >
                <FileText className="mr-2 h-4 w-4" />
                Generar Reporte
              </Button>
              <Button
                onClick={() => onNavigate?.("create-order")}
                className="bg-marfil text-marfil-letra hover:bg-white"
              >
                <Plus className="mr-2 h-4 w-4" />
                Nueva Orden de Producción
              </Button>
            </div>
          </div>

          <div className="ml-8 hidden lg:block">
            <div className="relative h-48 w-48">
              {/* Circulo marfil solido con el pulso en naranja: resalta sobre el banner. */}
              <div className="absolute inset-0 animate-pulse rounded-full bg-marfil/20" />
              <div className="delay-75 absolute inset-4 animate-pulse rounded-full bg-marfil/30" />
              <div className="absolute inset-8 flex items-center justify-center rounded-full bg-marfil shadow-lg">
                <Activity className="h-16 w-16 text-marfil-letra" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  );
}
