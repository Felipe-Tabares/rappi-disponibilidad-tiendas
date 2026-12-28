# 5. Arquitectura

[Volver al inicio](../README.md)

```mermaid
flowchart LR
  CSV[201 CSV] --> ETL[ETL en Python]
  ETL --> DB[(DuckDB)]
  ETL --> JS[datos.js]
  JS --> WEB[Tablero]
  WEB --> API[FastAPI]
  API --> DB
  API --> LLM[Claude por OpenRouter]
```

| Decisión | Por qué |
|---|---|
| Tablero estático sin framework | Carga rápido y sigue funcionando aunque falle el chatbot |
| Apache ECharts | Motor de gráficas de código abierto, con zoom, zonas marcadas y mapa de calor |
| DuckDB | Base analítica en un solo archivo. Para 67.141 filas no hace falta un servidor de base de datos |
| AWS en lugar de Vercel, Netlify o Railway | El enunciado los menciona como opciones y ya tengo experiencia en AWS |
| Terraform | El servidor se puede recrear o borrar por completo desde el código |
| Caddy | HTTPS automático, con TLS 1.3 e intercambio de claves híbrido poscuántico (X25519MLKEM768) |

## Qué haría con más tiempo

1. Conectar la fuente en vivo y enviar una alerta cuando se cumpla la regla.
2. Guardar tienda, ciudad y motivo para pasar de "cuándo" a "por qué".
3. Usar más semanas de datos y un calendario de festivos por país.
