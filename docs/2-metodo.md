# 2. Cómo se decide qué es una caída

[Volver al inicio](../README.md)

1. **Lo esperado.** Para cada tramo de 5 minutos se toma la mediana de los días completos del mismo tipo (entre semana o domingo) a esa misma hora. La mediana evita que un solo día raro mueva la referencia.
2. **Lo que pasó.** El promedio de tiendas visibles en ese tramo.
3. **La diferencia.** Qué porcentaje quedó por debajo de lo esperado.

## Reglas

| Nombre | Regla | Resultado |
|---|---|---|
| Caída prolongada | Más de 30 % por debajo de lo esperado durante 10 minutos o más | 1 |
| Baja breve | Más de 20 % por debajo de los minutos vecinos durante 3 minutos o más, de 9 a. m. a 11 p. m. | 2 |
| Día bajo | Más de 15 % por debajo de lo esperado en la mediana del día | 1 (lunes 2-feb) |

**Los límites los definí yo, no Rappi.** En producción los ajustaría con el equipo de monitoreo.

## ¿El resultado depende del límite?

| Límite | Martes 10-feb | Lunes 2-feb |
|---|---|---|
| 20 % | Lo marca | Marca gran parte del día |
| 25 % | Lo marca | Marca varias horas |
| **30 %** | **Lo marca** | **No lo marca** |
| 40 % | Lo marca | No lo marca |

La caída del 10 de febrero aparece siempre. El 2 de febrero llegó a 29,7 %, cerca del límite, pero bajó de forma gradual y durante horas: por eso se clasifica como día bajo.

Esta tabla incluye el propio día en la referencia. Si se excluye, con el límite de 30 % también aparecen el lunes 2-feb (15 minutos, 30,7 %) y el domingo 8-feb (10 minutos, 39 %, la misma baja breve). El 10 de febrero sigue siendo la única caída larga y profunda.

Coincide con un festivo en México, aunque el lunes 9 también estuvo bajo (11 %). Con dos lunes no se puede saber si es el festivo o el día de la semana.
