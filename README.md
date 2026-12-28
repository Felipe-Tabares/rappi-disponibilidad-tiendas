# Disponibilidad de tiendas: ¿patrón normal o posible falla?

Tablero y chatbot sobre el monitoreo de tiendas visibles en la app, del 1 al 11 de febrero de 2026.
Solución de **Andrés Felipe Tabares Benavides** a la prueba técnica *AI-Powered Dashboard* de Rappi Makers 2026.

**Ver en línea: https://datos.qoralabs.co** · [Presentación en PDF](presentacion/Presentacion-Disponibilidad-de-Tiendas.pdf)

![Tablero](docs/img/tablero.png)

## El problema

Las tiendas visibles suben y bajan todos los días. La pregunta útil es **cuándo una baja es normal** (la noche, un domingo) **y cuándo parece una falla** que alguien debe revisar.

## Qué encontré

| Hallazgo | Cifra | Qué tan firme es |
|---|---|---|
| Caída prolongada el martes 10-feb, de 3:25 a 4:40 p. m. | 69,5 % por debajo de lo esperado, 75 min | Alta: aparece con límites de 20, 25, 30 y 40 % |
| Dos bajas breves: 5-feb 9:10 p. m. y 8-feb 6:32 p. m. | 30,7 % en 4 min y 39,1 % en 6 min | Media: dependen de la regla de bajas breves |
| Los domingos hay menos tiendas visibles | 12,5 % menos que entre semana | Indicio: solo hay 2 domingos |

Los datos muestran **cuándo** bajó, no **por qué**. La causa pudo estar en la plataforma o en el propio monitoreo.

## Recorrido por el repositorio

| Si quiere saber | Lea |
|---|---|
| Qué traían los datos y cómo se limpiaron | [docs/1-datos.md](docs/1-datos.md) |
| Cómo se decide qué es una caída | [docs/2-metodo.md](docs/2-metodo.md) |
| Cómo responde el chatbot y cómo se protege | [docs/3-chatbot.md](docs/3-chatbot.md) |
| Qué herramientas de IA usé, cómo y por qué | [docs/4-uso-de-ia.md](docs/4-uso-de-ia.md) |
| Dónde corre y por qué | [docs/5-arquitectura.md](docs/5-arquitectura.md) |

| Carpeta | Contenido |
|---|---|
| [`etl/`](etl) | Lee los 201 CSV, limpia, crea la base y genera los datos del tablero |
| [`sitio/`](sitio) | Tablero y chat (HTML, CSS y JavaScript, sin framework) |
| [`api/`](api) | Backend del chatbot (FastAPI y DuckDB) |
| [`presentacion/`](presentacion) | Láminas de la presentación |
| [`pruebas/`](pruebas) | Auditoría de los datos, seguridad del SQL y examen del chatbot |
| [`infra/`](infra) | Servidor en AWS con Terraform |
| [`servidor/`](servidor) | Docker Compose y Caddy (HTTPS) |

## Cómo reproducirlo

Los CSV pertenecen a Rappi y no están en este repositorio. Descomprímalos en `datos/crudo/csv/` y ejecute:

```bash
pip install -r requirements.txt
python3 etl/etl_disponibilidad.py datos/crudo/csv   # crea la base y sitio/datos.js
python3 pruebas/auditoria.py                        # compara los CSV con la base, valor por valor
python3 -m http.server 8765 --directory sitio       # abre el tablero en http://127.0.0.1:8765
```

El chatbot necesita además una llave de OpenRouter:

```bash
pip install -r api/requirements.txt
cd api && OPENROUTER_API_KEY=... BASE_DATOS=../datos/publicar/disponibilidad.duckdb uvicorn main:app --port 8000
```
