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

## Comprobación automática de cifras

Al terminar, el código (no la IA) busca cada cifra de miles de la respuesta entre los valores que devolvió la base. Si todas están, aparece un visto verde. Si alguna no está, se avisa que la IA la calculó o la redondeó. No revisa porcentajes ni horas, ni si la consulta era la adecuada: para eso está "Ver el cálculo".

## Protecciones

| Riesgo | Protección |
|---|---|
| Que el modelo modifique los datos | Base en solo lectura y una única instrucción `SELECT`, revisada por el analizador de DuckDB |
| Que lea archivos del servidor | Acceso externo desactivado y configuración bloqueada |
| Consultas muy pesadas | 5 segundos, 256 MB y 100 filas como máximo |
| Falla pasajera del proveedor de IA | Un reintento y un modelo de respaldo (Claude Haiku 5.5) |
| Varias personas al mismo tiempo | Cada consulta usa su propio cursor, sin bloquear a las demás |
| Gasto excesivo | 10 preguntas por minuto por persona, 400 al día en total y memoria de respuestas |
| Código malicioso en la página | Política de seguridad de contenido (CSP) y todo el texto del modelo se escapa |
| Exponer la llave | Está solo en el servidor, nunca en el navegador |

## Memoria (caché)

- **Respuestas:** una pregunta suelta ya contestada se devuelve sin llamar al modelo. En una prueba pasó de 3,3 a 0,2 segundos. Si cambia la base de datos, se vuelve a calcular.
- **Instrucciones:** se marcan como reutilizables para que el proveedor pueda cobrar menos por la parte que se repite.

## Pruebas

- [`probar_consultas.py`](../pruebas/probar_consultas.py): 17 casos de SQL (3 válidos y 14 que deben rechazarse) y 200 consultas simultáneas. Todos pasan.
- [`evaluar_chat.py`](../pruebas/evaluar_chat.py): 14 preguntas con criterio de respuesta definido: cifras, datos que no existen, predicciones, inglés e intentos de manipulación. Resultado del 28-dic-2026: 14 de 14.

Un examen de 14 preguntas no garantiza que siempre acierte. Por eso cada respuesta muestra su cálculo.
