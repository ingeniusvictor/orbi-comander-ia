/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

/**
 * ORBI Workspace: pantalla "Programación" (cuándo, dónde y quién ejecuta cada OT).
 * El contenido vive en ProgramacionPanel, que también usa la pestaña "Programación" de OT Center.
 */
import React from 'react';
import { PlanPreventivo, Planta, OT, OTPrioridad } from '../types';
import PageHeader from './ui/PageHeader';
import ProgramacionPanel from './ProgramacionPanel';

interface WorkspaceProps {
  planificacion: PlanPreventivo[];
  plantas: Planta[];
  ots: OT[];
  onUpdate: (updatedPlan: PlanPreventivo[]) => void;
  onUpdateOts?: (updatedOts: OT[]) => void;
  userRole: string;
  vehiculos?: any[];
  recursos?: any[];
  repuestos?: any[];
  herramientas?: any[];
  escalas?: any[];
  onAddAuditLog?: (
    accion: string,
    modulo: string,
    otCode?: string,
    plantaName?: string,
    comentario?: string,
    criticidad?: OTPrioridad
  ) => void;
  username?: string;
  onNavigate?: (view: string) => void;
}

export default function Workspace({ plantas, ots, onUpdateOts, userRole, escalas = [], username, onNavigate }: WorkspaceProps) {
  return (
    <ProgramacionPanel
      plantas={plantas}
      ots={ots}
      onUpdateOts={onUpdateOts}
      userRole={userRole}
      escalas={escalas}
      username={username}
      onNavigate={onNavigate}
      encabezado={(pestanas, registros, vista) => (
        <PageHeader titulo="Programación" migas={['Programación', vista]} registros={registros}>
          {pestanas}
        </PageHeader>
      )}
    />
  );
}
