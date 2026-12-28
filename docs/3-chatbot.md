# 3. El chatbot

[Volver al inicio](../README.md)

```mermaid
flowchart LR
  A[Pregunta] --> B[El modelo escribe SQL]
  B --> C[El código valida y ejecuta]
  C -->|error| B
  C --> D[Respuesta, SQL y filas usadas]
```

## Por qué SQL y no búsqueda vectorial

La búsqueda vectorial encuentra textos parecidos. Aquí todo son números: para saber un máximo o un promedio hay que calcularlo sobre todas las filas, y eso lo hace SQL con exactitud.

Cada respuesta con cifras incluye "Ver el cálculo", con la consulta y las filas usadas.

## Protecciones

| Riesgo | Protección |
|---|---|
| Que el modelo modifique los datos | Base en solo lectura y una única instrucción `SELECT`, revisada por el analizador de DuckDB |
| Que lea archivos del servidor | Acceso externo desactivado y configuración bloqueada |
| Consultas muy pesadas | 5 segundos, 256 MB y 100 filas como máximo |
| Gasto excesivo | 10 preguntas por minuto por persona, 400 al día en total y memoria de respuestas |
| Código malicioso en la página | Política de seguridad de contenido (CSP) y todo el texto del modelo se escapa |
| Exponer la llave | Está solo en el servidor, nunca en el navegador |

## Memoria (caché)

- **Respuestas:** una pregunta suelta ya contestada se devuelve sin llamar al modelo. En una prueba pasó de 3,3 a 0,2 segundos. Si cambia la base de datos, se vuelve a calcular.
- **Instrucciones:** se marcan como reutilizables para que el proveedor pueda cobrar menos por la parte que se repite.

## Pruebas

- [`probar_consultas.py`](../pruebas/probar_consultas.py): 17 casos de SQL (3 válidos y 14 que deben rechazarse). Todos pasan.
- [`evaluar_chat.py`](../pruebas/evaluar_chat.py): 8 preguntas con respuesta conocida, incluidas datos que no existen y un intento de manipulación. Resultado del 28-dic-2026: 8 de 8.

Un examen de 8 preguntas no garantiza que siempre acierte. Por eso cada respuesta muestra su cálculo.
