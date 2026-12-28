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
| Gasto excesivo | 10 preguntas por minuto por persona y 400 al día en total |
| Exponer la llave | Está solo en el servidor, nunca en el navegador |

## Pruebas

- [`probar_consultas.py`](../pruebas/probar_consultas.py): 17 casos de SQL (3 válidos y 14 que deben rechazarse). Todos pasan.
- [`evaluar_chat.py`](../pruebas/evaluar_chat.py): 8 preguntas con respuesta conocida, incluidas datos que no existen y un intento de manipulación. Resultado del 28-dic-2026: 8 de 8.

Un examen de 8 preguntas no garantiza que siempre acierte. Por eso cada respuesta muestra su cálculo.
