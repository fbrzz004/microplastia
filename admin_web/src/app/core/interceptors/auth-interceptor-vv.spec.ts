import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Auth } from '../services/auth';
import { API_BASE_URL } from '../config/api-config';
import { authInterceptor } from './auth-interceptor';

describe('V&V - Interceptor de seguridad HTTP (5 casos)', () => {
  let client: HttpClient;
  let httpMock: HttpTestingController;
  const authSimulado = {
    obtenerToken: vi.fn(),
    limpiarSesion: vi.fn(),
    obtenerUsuario: vi.fn(),
  };
  const routerSimulado = { navigate: vi.fn() };

  beforeEach(() => {
    vi.clearAllMocks();
    authSimulado.obtenerToken.mockReturnValue('token-de-prueba');
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        { provide: Auth, useValue: authSimulado },
        { provide: Router, useValue: routerSimulado },
      ],
    });
    client = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('VV-I01: agrega Authorization Bearer en solicitudes protegidas', () => {
    const url = `${API_BASE_URL}/admin/usuarios`;
    client.get(url).subscribe();
    const req = httpMock.expectOne(url);
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-de-prueba');
    req.flush([]);
  });

  it('VV-I02: no agrega Bearer al endpoint de login', () => {
    const url = `${API_BASE_URL}/auth/login`;
    client.post(url, { correo: 'demo@prueba.test', password: 'simulada' }).subscribe();
    const req = httpMock.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({ access_token: 'simulado' });
  });

  it('VV-I03: no transmite el JWT a dominios externos', () => {
    const url = 'https://dominio-externo.test/recurso';
    client.get(url).subscribe();
    const req = httpMock.expectOne(url);
    expect(req.request.headers.has('Authorization')).toBe(false);
    req.flush({});
  });

  it('VV-I04: ante 401 en endpoint protegido limpia la sesión y vuelve al login', () => {
    const url = `${API_BASE_URL}/admin/usuarios`;
    client.get(url).subscribe({ error: () => {} });
    const req = httpMock.expectOne(url);
    req.flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(authSimulado.limpiarSesion).toHaveBeenCalledOnce();
    expect(routerSimulado.navigate).toHaveBeenCalledWith(['/login']);
  });

  it('VV-I05: ante 403 y sin administrador invalida sesión', () => {
    authSimulado.obtenerUsuario.mockReturnValue(null);
    const url = `${API_BASE_URL}/admin/muestras`;
    client.get(url).subscribe({ error: () => {} });
    const req = httpMock.expectOne(url);
    req.flush({}, { status: 403, statusText: 'Forbidden' });
    expect(authSimulado.limpiarSesion).toHaveBeenCalledOnce();
    expect(routerSimulado.navigate).toHaveBeenCalledWith(['/login']);
  });
});
