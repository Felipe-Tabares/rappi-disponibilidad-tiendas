# 4. Uso de inteligencia artificial

[Volver al inicio](../README.md)

| Herramienta | Para qué | Por qué |
|---|---|---|
| Claude Code | Explorar los datos y escribir el ETL, el tablero, el backend, las pruebas y esta documentación | Trabaja sobre los archivos reales, ejecuta el código y corrige con el resultado |
| Claude Sonnet 5.6, por OpenRouter | Convertir preguntas en SQL y redactar la respuesta del chatbot | Buen manejo de SQL a bajo costo. El modelo se cambia con una variable |

## Cómo trabajé

La IA escribió la mayor parte del código. Yo dirigí el trabajo:

- Pedí entender el contexto de los datos y tener un plan antes de programar.
- Aprobé la pregunta de negocio. La relacioné con mi experiencia en una tienda de Rappi, donde a veces la tienda no aparece disponible.
- Decidí usar SQL en lugar de búsqueda vectorial.
- Decidí la infraestructura en AWS.
- Pedí una segunda revisión completa de los datos y del chatbot antes de entregar.

## Errores que encontramos al verificar

| Error | Corrección |
|---|---|
| La primera regla detectaba una sola caída | La gráfica mostró dos bajas breves y se agregó una regla para ellas |
| La caída del 10-feb distorsionaba el promedio entre semana | Se cambió a la mediana |
| El sábado se comparaba consigo mismo | Ahora aparece "Sin comparación" |
| La gráfica unía con una línea los tramos sin medición | La línea se corta en los vacíos de más de 10 minutos |
| Con varias preguntas al mismo tiempo el chatbot fallaba | Cada consulta usa su propio cursor y se agregó una prueba de 200 simultáneas |
| El festivo parecía explicar el lunes 2-feb | El lunes 9 también fue bajo: quedó como hipótesis |

**Regla de trabajo:** la IA propone, el código calcula y cada cifra se comprueba contra su consulta.
