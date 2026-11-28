from datetime import datetime
from io import BytesIO
from pathlib import Path
from textwrap import wrap

from pypdf import PdfReader, PdfWriter
from reportlab.lib import colors
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

BASE = Path(__file__).resolve().parent
PANEL = "http://localhost:4200"
API = "http://127.0.0.1:8000/api/v1"
CASOS = [
    ("INT-01", "Inicio de sesión administrativo", "POST", "/auth/login",
     "Ingresar las credenciales de un administrador activo en el formulario. Comprobar el HTTP 200, el rol y el estado en el JSON, la emisión de un token y la navegación a Dashboard."),
    ("INT-02", "Indicadores del Dashboard", "GET", "/admin/dashboard",
     "Abrir Dashboard con sesión activa. Comprobar el HTTP 200 y comparar los totales de muestras, partículas y usuarios del JSON con las tres tarjetas visibles."),
    ("INT-03", "Listado de muestras", "GET", "/admin/muestras",
     "Abrir Muestras. Comprobar el HTTP 200 y contrastar el ID y la cantidad de partículas de la primera fila visible con el registro del JSON. Si la lista está vacía, verificar el mensaje correspondiente."),
    ("INT-04", "Listado de usuarios", "GET", "/admin/usuarios",
     "Abrir Usuarios. Comprobar el HTTP 200 y contrastar el ID y el estado de la primera fila visible con el registro del JSON. Si la lista está vacía, verificar el mensaje correspondiente."),
]
NAVY, TEAL, GREY = "#17364D", "#006C73", "#475968"

def filas(c, texto, x, y, ancho=87, tam=11):
    c.setFillColor(colors.HexColor(GREY))
    c.setFont("Helvetica", tam)
    for linea in wrap(texto, ancho):
        c.drawString(x, y, linea)
        y -= tam + 4
    return y

def encabezado(c, titulo, subtitulo, pagina):
    c.setFillColor(colors.HexColor(NAVY))
    c.rect(0, 685, 612, 107, fill=1, stroke=0)
    c.setFillColor(colors.white)
    c.setFont("Helvetica-Bold", 10)
    c.drawString(42, 756, "MICROPLASTIA   /   VERIFICACIÓN Y VALIDACIÓN   /   GRUPO 02")
    c.setFont("Helvetica-Bold", 23)
    c.drawString(42, 719, titulo)
    c.setFont("Helvetica", 10)
    c.drawString(42, 698, subtitulo)
    c.setFillColor(colors.HexColor(GREY))
    c.setFont("Helvetica", 9)
    c.drawString(42, 29, "Panel administrativo Angular   |   Integración con FastAPI")
    c.drawRightString(570, 29, str(pagina))

def titulo(c, texto, y):
    c.setFillColor(colors.HexColor(TEAL))
    c.setFont("Helvetica-Bold", 13)
    c.drawString(42, y, texto)
    return y - 20

def nuevos():
    return [dict(id=i, titulo=t, metodo=m, ruta=r, estado="Pendiente", observado="Sin ejecución registrada.", http=None, imagen=None) for i,t,m,r,_ in CASOS]

def generar(destino, resultados=None, fecha=None):
    original = PdfReader(BASE / "informe_original.pdf")
    n = len(original.pages)
    buffer = BytesIO()
    c = canvas.Canvas(buffer, pagesize=(612,792))
    encabezado(c, "8. Integración real de Angular con FastAPI", "Ampliación de la sesión 13   /   Pruebas desde Chromium", n+1)
    y = titulo(c, "Alcance de la ampliación", 653)
    y = filas(c, "El informe previo documenta 57 pruebas aprobadas en Vitest con HTTP simulado y 44,10 % de cobertura de líneas. Esta sección evalúa cuatro operaciones desde la interfaz Angular con el backend local y su base de datos configurada.",42,y)
    y = filas(c, "Panel: " + PANEL + "     |     API: " + API,42,y-4)
    y = filas(c, "Condiciones: ambos servidores activos, CORS habilitado para el origen del panel y una cuenta administrativa de prueba. El navegador abre una sesión nueva y bloquea los service workers.",42,y-4)
    y = titulo(c, "Casos y criterios de aprobación", y-14)
    for i,t,m,r,desc in CASOS:
        c.setFillColor(colors.HexColor(NAVY))
        c.setFont("Helvetica-Bold",11)
        c.drawString(42,y, i+"   "+t)
        y=filas(c, m+" /api/v1"+r,42,y-15,tam=10)
        y=filas(c,desc,42,y,ancho=98,tam=10)-8
    y = titulo(c, "Estado de la evidencia", y-4)
    datos = resultados if resultados is not None else nuevos()
    aprobados = sum(x['estado']=='Aprobada' for x in datos)
    fallidos = sum(x['estado']=='Fallida' for x in datos)
    if fecha:
        mensaje = f"Ejecución: {fecha}. Aprobadas: {aprobados}/4. Fallidas: {fallidos}/4. Pendientes o bloqueadas: {4-aprobados-fallidos}/4. Los detalles de esta corrida figuran a continuación."
    else:
        mensaje = "Cuatro casos preparados; pendientes de ejecución (0/4 con evidencia). Al ejecutar el paquete se genera otra copia de este informe con los estados observados y las capturas disponibles."
    filas(c,mensaje.replace(';',','),42,y)
    c.showPage()
    if resultados is not None:
        for idx,row in enumerate(datos, 2):
            encabezado(c, row['id']+"   "+row['titulo'], fecha, n+idx)
            y=titulo(c, "Resultado: "+row['estado'], 650)
            y=filas(c,row['metodo']+" "+API+row['ruta'],42,y)
            y=filas(c,"HTTP observado: "+str(row['http'] or "sin respuesta registrada"),42,y-6)
            y=filas(c,row['observado'],42,y-6)
            if row['imagen']:
                y=titulo(c, "Captura del panel durante la prueba", y-23)
                img=ImageReader(str(Path(destino).parent/row['imagen']))
                w,h=img.getSize()
                scale=min(528/w,(y-100)/h)
                c.drawImage(img,42,y-h*scale,width=w*scale,height=h*scale,mask='auto')
            c.showPage()
    c.save()
    buffer.seek(0)
    writer=PdfWriter()
    writer.append(original)
    writer.append(PdfReader(buffer))
    writer.add_metadata({"/Title":"MicroplastIA | Pruebas Angular e integración con FastAPI"})
    writer.write(str(destino))
