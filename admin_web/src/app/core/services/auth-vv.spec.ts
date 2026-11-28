import { TestBed } from '@angular/core/testing';
import { HttpClient, HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Auth, LoginResponse } from './auth';
import { API_BASE_URL } from '../config/api-config';

describe('V&V - Servicio de autenticación (10 casos)', () => {
  let auth: Auth;
  let httpMock: HttpTestingController;

  const usuarioAdmin = {
    id_usuario: 1,
    nombre: 'Admin Prueba',
    apellido: null,
    correo: 'admin@prueba.test',
    rol: 'administrador',
    estado: true,
  };

  const tokenConExpiracion = (exp: number): string =>
    `cabecera.${btoa(JSON.stringify({ exp }))}.firma-simulada`;

  const respuesta = (token: string): LoginResponse => ({
    access_token: token,
    token_type: 'bearer',
    usuario: { ...usuarioAdmin },
  });

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [Auth, provideHttpClient(), provideHttpClientTesting()],
    });
    auth = TestBed.inject(Auth);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify(); // Garantiza que todas las solicitudes HTTP quedaron simuladas.
    localStorage.clear();
    sessionStorage.clear();
  });

  it('VV-A01: normaliza el correo y envía el login al endpoint correcto', () => {
    const demo = respuesta('token-simulado');
    let resultado: LoginResponse | undefined;
    auth.login('  ADMIN@PRUEBA.TEST  ', 'clave-simulada').subscribe(r => (resultado = r));
    const req = httpMock.expectOne(`${API_BASE_URL}/auth/login`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ correo: 'admin@prueba.test', password: 'clave-simulada' });
    req.flush(demo);
    expect(resultado).toEqual(demo);
  });

  it('VV-A02: comunica el rechazo HTTP 401 de credenciales inválidas', () => {
    let codigo = 0;
    auth.login('admin@prueba.test', 'incorrecta').subscribe({
      error: (error: HttpErrorResponse) => (codigo = error.status),
    });
    const req = httpMock.expectOne(`${API_BASE_URL}/auth/login`);
    req.flush({ detail: 'Credenciales incorrectas' }, { status: 401, statusText: 'Unauthorized' });
    expect(codigo).toBe(401);
  });

  it('VV-A03: guarda una sesión persistente en localStorage', () => {
    const demo = respuesta('token-persistente');
    auth.guardarSesion(demo, true);
    expect(localStorage.getItem('access_token')).toBe(demo.access_token);
    expect(JSON.parse(localStorage.getItem('usuario')!)).toEqual(demo.usuario);
    expect(sessionStorage.getItem('access_token')).toBeNull();
  });

  it('VV-A04: guarda una sesión temporal en sessionStorage', () => {
    const demo = respuesta('token-temporal');
    auth.guardarSesion(demo, false);
    expect(sessionStorage.getItem('access_token')).toBe(demo.access_token);
    expect(localStorage.getItem('access_token')).toBeNull();
  });

  it('VV-A05: rechaza datos de usuario corruptos en almacenamiento', () => {
    sessionStorage.setItem('usuario', '{json-malformado');
    expect(auth.obtenerUsuario()).toBeNull();
  });

  it('VV-A06: impide el acceso de un usuario sin rol administrador', () => {
    const token = tokenConExpiracion(Math.floor(Date.now() / 1000) + 3600);
    auth.guardarSesion({ ...respuesta(token), usuario: { ...usuarioAdmin, rol: 'usuario' } }, false);
    expect(auth.sesionValida()).toBe(false);
    expect(auth.obtenerToken()).toBeNull();
  });

  it('VV-A07: impide el acceso de un administrador inactivo', () => {
    const token = tokenConExpiracion(Math.floor(Date.now() / 1000) + 3600);
    auth.guardarSesion({ ...respuesta(token), usuario: { ...usuarioAdmin, estado: false } }, false);
    expect(auth.sesionValida()).toBe(false);
    expect(auth.obtenerToken()).toBeNull();
  });

  it('VV-A08: invalida sesiones cuyo JWT ha expirado', () => {
    const expirado = tokenConExpiracion(Math.floor(Date.now() / 1000) - 60);
    auth.guardarSesion(respuesta(expirado), false);
    expect(auth.sesionValida()).toBe(false);
    expect(sessionStorage.getItem('access_token')).toBeNull();
  });

  it('VV-A09: acepta un administrador activo con JWT vigente (comprobación local)', () => {
    const vigente = tokenConExpiracion(Math.floor(Date.now() / 1000) + 3600);
    auth.guardarSesion(respuesta(vigente), false);
    expect(auth.sesionValida()).toBe(true);
    expect(auth.esAdministrador()).toBe(true);
  });

  it('VV-A10: elimina los datos de ambas modalidades al cerrar sesión', () => {
    localStorage.setItem('access_token', 'antiguo');
    localStorage.setItem('usuario', '{}');
    sessionStorage.setItem('access_token', 'temporal');
    sessionStorage.setItem('usuario', '{}');
    auth.logout();
    expect(localStorage.getItem('access_token')).toBeNull();
    expect(localStorage.getItem('usuario')).toBeNull();
    expect(sessionStorage.getItem('access_token')).toBeNull();
    expect(sessionStorage.getItem('usuario')).toBeNull();
  });
});
