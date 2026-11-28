/**
 * MicroplastIA - Verificación y Validación del servicio administrativo.
 * Pruebas unitarias/de contrato HTTP con HttpTestingController.
 * No se envía ningún HTTP real a FastAPI, Render o Supabase.
 */
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  Admin,
  AdminNotificationListResponse,
  AdminNotificationReadResponse,
  AdminReportResponse,
  DashboardAdmin,
  MuestraAdmin,
  UsuarioAdmin,
} from './admin';
import { API_BASE_URL } from '../config/api-config';

describe('V&V - Servicio administrativo (20 casos)', () => {
  let admin: Admin;
  let httpMock: HttpTestingController;
  const url = `${API_BASE_URL}/admin`;

  const dashboard: DashboardAdmin = {
    muestras_analizadas: 12,
    particulas_detectadas: 48,
    usuarios_registrados: 7,
    modelo_activo: 'tflite-demo',
    modelo_operativo: true,
    resolucion_inferencia: 640,
    umbral_confianza: 0.25,
    numero_clases: 4,
    tiempo_promedio_inferencia_ms: 210,
    ultima_inferencia_ms: 230,
    distribucion: { fibra: 5, fragmento: 4, gránulo: 2, película: 1 },
    analisis_con_modelo: 12,
    uso_downloaded: 10,
    uso_fallback: 2,
    porcentaje_downloaded: 83.33,
    porcentaje_fallback: 16.67,
    alerta_fallback: false,
  };

  const muestra: MuestraAdmin = {
    id_muestra: 15,
    id_resultado: 28,
    codigo: 'TEST-MUESTRA-015',
    usuario: 'Usuario ficticio',
    correo: 'usuario@prueba.test',
    fecha: '2026-11-21T09:00:00',
    total_particulas: 4,
    confianza_promedio: 0.81,
    estado: 'analizado',
    modelo_nombre: 'tflite-demo',
    modelo_version: 'v1',
    modelo_origen: 'downloaded',
  };

  const usuario: UsuarioAdmin = {
    id_usuario: 8,
    nombre: 'Usuario',
    apellido: 'Ficticio',
    correo: 'usuario@prueba.test',
    rol: 'usuario',
    estado: true,
    muestras_realizadas: 3,
    ultimo_analisis: '2026-11-20T14:00:00',
  };

  const reporte: AdminReportResponse = {
    success: true,
    message: 'Reporte generado (simulación)',
    data: {
      filename: 'reporte-test.pdf',
      report_url: 'https://example.test/reporte-test.pdf',
      total_analyses: 2,
      generated_at: '2026-11-21T09:00:00',
    },
  };

  const notificacion = {
    id: 3,
    type: 'info',
    title: 'Notificación de prueba',
    message: 'Datos ficticios',
    result_id: 28,
    is_read: false,
    created_at: '2026-11-21T09:00:00',
  };

  const notificaciones: AdminNotificationListResponse = {
    success: true,
    data: { items: [notificacion], total: 1, unread_count: 1, limit: 20, offset: 0 },
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [Admin, provideHttpClient(), provideHttpClientTesting()],
    });
    admin = TestBed.inject(Admin);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    // Falla si una petición no quedó interceptada y resuelta mediante mock.
    httpMock.verify();
  });

  // DASHBOARD - 4 casos
  it('VV-D01: solicita dashboard mediante GET a la ruta administrativa', () => {
    admin.obtenerDashboard().subscribe();
    const req = httpMock.expectOne(`${url}/dashboard`);
    expect(req.request.method).toBe('GET');
    expect(req.request.body).toBeNull();
    req.flush(dashboard);
  });

  it('VV-D02: entrega las métricas de las muestras y partículas recibidas', () => {
    let recibido: DashboardAdmin | undefined;
    admin.obtenerDashboard().subscribe(r => (recibido = r));
    httpMock.expectOne(`${url}/dashboard`).flush(dashboard);
    expect(recibido?.muestras_analizadas).toBe(12);
    expect(recibido?.particulas_detectadas).toBe(48);
    expect(recibido?.modelo_activo).toBe('tflite-demo');
  });

  it('VV-D03: entrega correctamente el dashboard con cantidades cero', () => {
    let recibido: DashboardAdmin | undefined;
    admin.obtenerDashboard().subscribe(r => (recibido = r));
    httpMock.expectOne(`${url}/dashboard`).flush({
      ...dashboard,
      muestras_analizadas: 0,
      particulas_detectadas: 0,
      usuarios_registrados: 0,
    });
    expect(recibido?.muestras_analizadas).toBe(0);
    expect(recibido?.particulas_detectadas).toBe(0);
  });

  it('VV-D04: propaga un error HTTP 500 del dashboard', () => {
    let codigo: number | undefined;
    admin.obtenerDashboard().subscribe({ error: (e: HttpErrorResponse) => (codigo = e.status) });
    httpMock.expectOne(`${url}/dashboard`).flush(
      { detail: 'Error simulado' }, { status: 500, statusText: 'Server Error' },
    );
    expect(codigo).toBe(500);
  });

  // MUESTRAS - 4 casos
  it('VV-M01: consulta muestras con GET sin enviar un cuerpo', () => {
    admin.obtenerMuestras().subscribe();
    const req = httpMock.expectOne(`${url}/muestras`);
    expect(req.request.method).toBe('GET');
    expect(req.request.body).toBeNull();
    req.flush([muestra]);
  });

  it('VV-M02: conserva los identificadores y datos de trazabilidad de la muestra', () => {
    let recibido: MuestraAdmin[] = [];
    admin.obtenerMuestras().subscribe(r => (recibido = r));
    httpMock.expectOne(`${url}/muestras`).flush([muestra]);
    expect(recibido[0].id_muestra).toBe(15);
    expect(recibido[0].id_resultado).toBe(28);
    expect(recibido[0].modelo_version).toBe('v1');
    expect(recibido[0].modelo_origen).toBe('downloaded');
  });

  it('VV-M03: permite recibir una lista de muestras vacía', () => {
    let recibido: MuestraAdmin[] | undefined;
    admin.obtenerMuestras().subscribe(r => (recibido = r));
    httpMock.expectOne(`${url}/muestras`).flush([]);
    expect(recibido).toEqual([]);
  });

  it('VV-M04: propaga un error HTTP 503 de consulta de muestras', () => {
    let codigo: number | undefined;
    admin.obtenerMuestras().subscribe({ error: (e: HttpErrorResponse) => (codigo = e.status) });
    httpMock.expectOne(`${url}/muestras`).flush(
      { detail: 'Servicio no disponible (simulado)' }, { status: 503, statusText: 'Unavailable' },
    );
    expect(codigo).toBe(503);
  });

  // USUARIOS - 4 casos
  it('VV-U01: consulta usuarios mediante GET al endpoint correcto', () => {
    admin.obtenerUsuarios().subscribe();
    const req = httpMock.expectOne(`${url}/usuarios`);
    expect(req.request.method).toBe('GET');
    expect(req.request.body).toBeNull();
    req.flush([usuario]);
  });

  it('VV-U02: conserva los datos y estado recibidos de un usuario', () => {
    let recibido: UsuarioAdmin[] = [];
    admin.obtenerUsuarios().subscribe(r => (recibido = r));
    httpMock.expectOne(`${url}/usuarios`).flush([usuario]);
    expect(recibido).toHaveLength(1);
    expect(recibido[0].correo).toBe('usuario@prueba.test');
    expect(recibido[0].estado).toBe(true);
    expect(recibido[0].muestras_realizadas).toBe(3);
  });

  it('VV-U03: permite recibir una lista de usuarios vacía', () => {
    let recibido: UsuarioAdmin[] | undefined;
    admin.obtenerUsuarios().subscribe(r => (recibido = r));
    httpMock.expectOne(`${url}/usuarios`).flush([]);
    expect(recibido).toEqual([]);
  });

  it('VV-U04: comunica una respuesta HTTP 403 de consulta de usuarios', () => {
    let codigo: number | undefined;
    admin.obtenerUsuarios().subscribe({ error: (e: HttpErrorResponse) => (codigo = e.status) });
    httpMock.expectOne(`${url}/usuarios`).flush(
      { detail: 'Sin permiso (simulado)' }, { status: 403, statusText: 'Forbidden' },
    );
    expect(codigo).toBe(403);
  });

  // REPORTES - 4 casos
  it('VV-R01: envía result_ids por POST al generar un reporte', () => {
    admin.generarReporte([28, 29]).subscribe();
    const req = httpMock.expectOne(`${url}/reporte`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ result_ids: [28, 29] });
    req.flush(reporte);
  });

  it('VV-R02: permite procesar la respuesta de un reporte generado', () => {
    let recibido: AdminReportResponse | undefined;
    admin.generarReporte([28, 29]).subscribe(r => (recibido = r));
    httpMock.expectOne(`${url}/reporte`).flush(reporte);
    expect(recibido?.success).toBe(true);
    expect(recibido?.data.total_analyses).toBe(2);
    expect(recibido?.data.filename).toBe('reporte-test.pdf');
  });

  it('VV-R03: conserva una lista vacía de identificadores en el cuerpo del POST', () => {
    admin.generarReporte([]).subscribe();
    const req = httpMock.expectOne(`${url}/reporte`);
    expect(req.request.body).toEqual({ result_ids: [] });
    req.flush({ ...reporte, data: { ...reporte.data, total_analyses: 0 } });
  });

  it('VV-R04: propaga un error HTTP 500 al generar un reporte', () => {
    let codigo: number | undefined;
    admin.generarReporte([28]).subscribe({ error: (e: HttpErrorResponse) => (codigo = e.status) });
    httpMock.expectOne(`${url}/reporte`).flush(
      { detail: 'Error simulado' }, { status: 500, statusText: 'Server Error' },
    );
    expect(codigo).toBe(500);
  });

  // NOTIFICACIONES - 4 casos
  it('VV-N01: consulta notificaciones con paginación 20 y 0', () => {
    admin.obtenerNotificaciones().subscribe();
    const req = httpMock.expectOne(r =>
      r.url === `${API_BASE_URL}/notifications` &&
      r.params.get('limit') === '20' &&
      r.params.get('offset') === '0',
    );
    expect(req.request.method).toBe('GET');
    req.flush(notificaciones);
  });

  it('VV-N02: entrega conteo de notificaciones no leídas', () => {
    let recibido: AdminNotificationListResponse | undefined;
    admin.obtenerNotificaciones().subscribe(r => (recibido = r));
    const req = httpMock.expectOne(`${API_BASE_URL}/notifications?limit=20&offset=0`);
    req.flush(notificaciones);
    expect(recibido?.data.total).toBe(1);
    expect(recibido?.data.unread_count).toBe(1);
    expect(recibido?.data.items[0].is_read).toBe(false);
  });

  it('VV-N03: solicita marcar una notificación como leída mediante POST simulado', () => {
    let recibido: AdminNotificationReadResponse | undefined;
    admin.marcarNotificacionLeida(3).subscribe(r => (recibido = r));
    const req = httpMock.expectOne(`${API_BASE_URL}/notifications/3/read`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush({ success: true, data: { ...notificacion, is_read: true } });
    expect(recibido?.data.is_read).toBe(true);
  });

  it('VV-N04: solicita marcar todas como leídas mediante POST simulado', () => {
    let completado = false;
    admin.marcarTodasNotificacionesLeidas().subscribe(() => (completado = true));
    const req = httpMock.expectOne(`${API_BASE_URL}/notifications/read-all`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({});
    req.flush(null);
    expect(completado).toBe(true);
  });
});
