import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, Router, RouterStateSnapshot } from '@angular/router';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Auth } from '../services/auth';
import { authGuard, authChildGuard, guestGuard } from './auth-guard';

describe('V&V - Guards de navegación (5 casos)', () => {
  const authSimulado = { sesionValida: vi.fn() };
  const routerSimulado = { createUrlTree: vi.fn((ruta: string[]) => ({ ruta })) };

  const run = (guard: typeof authGuard | typeof authChildGuard | typeof guestGuard) =>
    TestBed.runInInjectionContext(() =>
      guard({} as ActivatedRouteSnapshot, {} as RouterStateSnapshot),
    );

  beforeEach(() => {
    vi.clearAllMocks();
    TestBed.configureTestingModule({
      providers: [
        { provide: Auth, useValue: authSimulado },
        { provide: Router, useValue: routerSimulado },
      ],
    });
  });

  it('VV-G01: authGuard bloquea una sesión inválida y redirige al login', () => {
    authSimulado.sesionValida.mockReturnValue(false);
    expect(run(authGuard)).toEqual({ ruta: ['/login'] });
  });

  it('VV-G02: authGuard permite una sesión válida', () => {
    authSimulado.sesionValida.mockReturnValue(true);
    expect(run(authGuard)).toBe(true);
  });

  it('VV-G03: authChildGuard también protege las rutas hijas', () => {
    authSimulado.sesionValida.mockReturnValue(false);
    expect(run(authChildGuard)).toEqual({ ruta: ['/login'] });
  });

  it('VV-G04: guestGuard redirige al dashboard cuando ya hay sesión', () => {
    authSimulado.sesionValida.mockReturnValue(true);
    expect(run(guestGuard)).toEqual({ ruta: ['/dashboard'] });
  });

  it('VV-G05: guestGuard permite el login cuando no hay sesión', () => {
    authSimulado.sesionValida.mockReturnValue(false);
    expect(run(guestGuard)).toBe(true);
  });
});
