import getpass
import json
import re
import sys
from contextlib import contextmanager
from datetime import datetime

from playwright.sync_api import Error as BrowserError
from playwright.sync_api import TimeoutError as BrowserTimeout
from playwright.sync_api import expect, sync_playwright

from informe import API, BASE, PANEL, generar, nuevos


class Verificacion(Exception):
    pass


def comprobar(condicion, mensaje):
    if not condicion:
        raise Verificacion(mensaje)


def leer_respuesta(pagina, caso, accion):
    url = API + caso["ruta"]
    def coincide(respuesta):
        req = respuesta.request
        return (respuesta.url == url and req.method == caso["metodo"]
                and req.resource_type in ("fetch", "xhr") and req.frame == pagina.main_frame)
    with pagina.expect_response(coincide, timeout=35000) as pendiente:
        accion()
    respuesta = pendiente.value
    caso["http"] = respuesta.status
    comprobar(respuesta.status == 200, f"FastAPI devolvió HTTP {respuesta.status}. Revisar el registro de Uvicorn.")
    comprobar(not respuesta.from_service_worker, "La respuesta proviene de un service worker.")
    comprobar("application/json" in respuesta.headers.get("content-type", ""), "Se esperaba una respuesta JSON.")
    if caso["metodo"] == "GET":
        auth = respuesta.request.header_value("authorization") or ""
        comprobar(auth.startswith("Bearer ") and bool(auth[7:].strip()), "La solicitud del panel no incluyó la sesión Bearer.")
    return respuesta.json()


def login(pagina, caso, carpeta, correo, clave):
    pagina.goto(PANEL + "/login")
    pagina.locator("#email").fill(correo)
    pagina.locator("#password").fill(clave)
    datos = leer_respuesta(pagina, caso, lambda: pagina.get_by_role("button", name="Iniciar sesión").click())
    usuario = datos.get("usuario", {})
    comprobar(usuario.get("rol") == "administrador" and usuario.get("estado") is True,
              "La cuenta no figura como administrador activo.")
    comprobar(isinstance(datos.get("access_token"), str) and bool(datos["access_token"]), "Falta el token de sesión.")
    expect(pagina).to_have_url(PANEL + "/dashboard")
    cabecera = pagina.locator(".dashboard-page .page-header")
    expect(cabecera.get_by_role("heading", name="Dashboard")).to_be_visible()
    cabecera.screenshot(path=carpeta/"INT-01.png")
    return "FastAPI aceptó la cuenta administrativa activa. Angular abrió /dashboard después de recibir la sesión."


def dashboard(pagina, caso, carpeta):
    datos = leer_respuesta(pagina, caso, lambda: pagina.goto(PANEL + "/dashboard"))
    totales = []
    for etiqueta, campo in [("Muestras analizadas","muestras_analizadas"), ("Partículas detectadas","particulas_detectadas"), ("Usuarios registrados","usuarios_registrados")]:
        valor = datos.get(campo)
        comprobar(type(valor) is int and valor >= 0, "Indicador ausente o inválido: " + campo)
        tarjeta = pagina.locator(".stat-card").filter(has=pagina.get_by_text(etiqueta,exact=True))
        expect(tarjeta.locator(".stat-value")).to_have_text(str(valor))
        totales.append(etiqueta + ": " + str(valor))
    pagina.locator(".stats-grid").screenshot(path=carpeta/"INT-02.png")
    return "Coincidencia entre el JSON y las tres tarjetas. " + ". ".join(totales) + "."


@contextmanager
def paso_visual(descripcion):
    try:
        yield
    except (AssertionError, BrowserError) as error:
        raise Verificacion(descripcion) from error


def listado(pagina, caso, carpeta):
    muestras = caso["id"] == "INT-03"
    vista = "muestras" if muestras else "usuarios"
    clave = "id_muestra" if muestras else "id_usuario"
    destino = PANEL + "/" + vista
    datos = leer_respuesta(pagina, caso, lambda: pagina.goto(destino))
    comprobar(isinstance(datos, list), "El endpoint no devolvió un arreglo.")
    caso["registros_api"] = len(datos)
    with paso_visual(f"Angular no permaneció en /{vista} después de la consulta."):
        expect(pagina).to_have_url(destino)

    fila = pagina.locator("table:visible tbody tr:visible").first
    with paso_visual(f"La API devolvió {len(datos)} registros, pero no apareció una fila visible en la tabla de {vista}."):
        expect(fila).to_be_visible()

    if not datos:
        with paso_visual("La API devolvió 0 registros, pero falta el mensaje de lista vacía."):
            expect(fila.locator(".empty-message")).to_have_text("No se encontraron " + vista + " con esos filtros.")
        mensaje = "El JSON contenía 0 registros y Angular mostró el estado vacío de " + vista + "."
    else:
        celda_id = fila.locator(".sample-cell span" if muestras else ".user-info span")
        with paso_visual("La tabla está visible, pero falta la etiqueta de ID en la primera fila. Revisar la plantilla local."):
            expect(celda_id).to_be_visible()
            texto_id = celda_id.inner_text()
        coincidencia = re.fullmatch(r"\s*ID\s*#\s*([0-9]+)\s*", texto_id, flags=re.IGNORECASE)
        comprobar(coincidencia is not None, "La etiqueta está visible, pero no se reconoce el formato ID #número.")
        numero = int(coincidencia.group(1))
        registro = next((x for x in datos if x.get(clave) == numero), None)
        comprobar(registro is not None, f"El ID visible #{numero} no aparece en los {len(datos)} registros del JSON.")
        if muestras:
            cantidad = registro.get("total_particulas")
            comprobar(type(cantidad) is int, f"Falta total_particulas en el registro #{numero}.")
            valor = f"{cantidad} partículas"
            campo = fila.locator(".result-value")
        else:
            comprobar(type(registro.get("estado")) is bool, f"El estado del registro #{numero} no es booleano.")
            valor = "Activo" if registro["estado"] else "Inactivo"
            campo = fila.locator(".status-badge")
        with paso_visual(f"El registro #{numero} coincide, pero la celda del valor no está visible."):
            expect(campo).to_be_visible()
        with paso_visual(f"El registro #{numero} coincide, pero la celda no mostró el valor de la API: {valor}."):
            expect(campo).to_have_text(valor)
        mensaje = f"FastAPI devolvió {len(datos)} registros. La fila ID #{numero} coincide con el JSON. Valor mostrado: {valor}."

    privados = fila.locator(".user-cell strong, .user-cell span:not(.user-info span), .avatar, .email-cell, .sample-cell strong")
    with paso_visual("Los datos de la fila coincidieron, pero no se pudo guardar la captura de evidencia."):
        fila.screenshot(path=carpeta/(caso["id"] + ".png"), mask=[privados], mask_color="#526675")
    return mensaje


def ejecutar(pagina, carpeta, resultados, correo, clave):
    for caso in resultados:
        if caso["id"] != "INT-01" and resultados[0]["estado"] != "Aprobada":
            caso.update(estado="Bloqueada", observado="Se requiere el inicio de sesión del caso INT-01.")
            continue
        try:
            if caso["id"] == "INT-01":
                detalle = login(pagina, caso, carpeta, correo, clave)
            elif caso["id"] == "INT-02":
                detalle = dashboard(pagina, caso, carpeta)
            else:
                detalle = listado(pagina, caso, carpeta)
            caso.update(estado="Aprobada", observado=detalle, imagen=caso["id"] + ".png")
        except Verificacion as error:
            caso.update(estado="Fallida", observado=str(error))
        except (BrowserTimeout, AssertionError):
            msg = ("No se observó la petición esperada. Verificar URL, CORS, disponibilidad de ambos servidores y registro de Uvicorn."
                   if caso["http"] is None else "Se recibió respuesta, pero el panel no mostró la ruta, fila o valor esperado a tiempo.")
            caso.update(estado="Fallida", observado=msg)
        except (BrowserError, ValueError, TypeError, AttributeError, KeyError):
            caso.update(estado="Fallida", observado="No se pudo abrir el panel, interpretar la respuesta o capturar la vista. Revisar ambos servidores y la versión del panel.")
        print(caso["id"], caso["estado"], "| HTTP", caso["http"] or "-", "|", caso["observado"], flush=True)


def main():
    print(f"Angular: {PANEL}\nFastAPI: {API}\nUsa una cuenta administrativa de prueba.")
    correo = input("Correo de prueba: ").strip()
    clave = getpass.getpass("Contraseña (oculta): ")
    if not correo or not clave:
        print("Faltan credenciales. No se inició la ejecución.")
        return 2
    ahora = datetime.now().astimezone()
    carpeta = BASE / "evidencias" / ahora.strftime("%Y%m%d-%H%M%S-%f")
    carpeta.mkdir(parents=True)
    resultados = nuevos()
    try:
        with sync_playwright() as p:
            try:
                navegador = p.chromium.launch()
            except BrowserError:
                if sys.platform != "win32":
                    raise
                navegador = p.chromium.launch(channel="msedge")
            contexto = navegador.new_context(service_workers="block", viewport={"width":1440,"height":900}, locale="es-PE")
            pagina = contexto.new_page()
            pagina.set_default_timeout(20000)
            expect.set_options(timeout=15000)
            ejecutar(pagina, carpeta, resultados, correo, clave)
            navegador.close()
    except BrowserError:
        for caso in resultados:
            if caso["estado"] == "Pendiente":
                caso.update(estado="Bloqueada", observado="Chromium no estuvo disponible. Revisar la instalación de Playwright.")
    fecha = ahora.isoformat(timespec="seconds")
    (carpeta / "resultados.json").write_text(json.dumps({"fecha":fecha,"panel":PANEL,"api":API,"casos":resultados}, ensure_ascii=False, indent=2), encoding="utf-8")
    generar(carpeta / "Informe_Angular_FastAPI.pdf", resultados, fecha)
    print("\nResumen de esta ejecución")
    for caso in resultados:
        print(f'{caso["id"]}  {caso["metodo"]:4}  {caso["ruta"]:20} HTTP {caso["http"] or "-"}  {caso["estado"]}')
    print("Evidencias y PDF:", carpeta)
    return 0 if all(c["estado"] == "Aprobada" for c in resultados) else 1


if __name__ == "__main__":
    sys.exit(main())
