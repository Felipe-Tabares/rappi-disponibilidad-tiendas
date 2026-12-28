# 1. Los datos

[Volver al inicio](../README.md)

## Qué son

- 201 archivos CSV exportados de una herramienta de monitoreo, casi todos de una hora.
- Una sola métrica, `synthetic_monitoring_visible_stores`: cuántas tiendas se veían en la app, cada 10 segundos.
- Del 1 de febrero a las 6:11 a. m. al 11 de febrero de 2026 a las 3:00 p. m., hora de Colombia.
- Es **un solo total por momento**. No trae tienda, ciudad, país ni causa.

## Limpieza

| Paso | Lecturas | Por qué |
|---|---|---|
| Pasar de una columna por momento a una fila por medición | 69.128 | Así se puede consultar con SQL |
| Quitar repetidas | 1.987 | 4 archivos son copias y otros se traslapan. El valor repetido siempre era igual |
| Marcar ceros | 6 | Están en el primer o último instante de la jornada de medición: no son caídas |
| Declarar vacíos durante el día | 507 faltantes | 7 tramos sin medición. No se rellenan ni se cuentan como caída |
| Marcar el 11 de febrero | 3.213 | Día incompleto: no entra en las comparaciones entre días |

Resultado: **67.141 mediciones**.

## Cómo lo verifiqué

[`pruebas/auditoria.py`](../pruebas/auditoria.py) vuelve a leer los CSV sin usar el código del ETL. Los 67.141 valores coinciden uno por uno con la base.

## Otros meses

La pestaña "Cargar otro mes" analiza CSV del mismo formato en el navegador, con la misma regla de caída prolongada, sin enviarlos ni guardarlos. Quita repetidas, marca ceros y vacíos, y permite descargar los datos limpios. No se mezcla con febrero. Con los 201 archivos de febrero da lo mismo que el ETL: 67.141 mediciones, 1.987 repetidas y la caída del 10 de febrero.

Guardar un mes de forma permanente exige ejecutar el ETL y revisar los hallazgos. No se permite desde la página porque es pública y no tiene inicio de sesión.

## Límites

- Solo hay un sábado, así que no tiene con qué compararse. Los domingos son dos.
- El vacío más largo es el domingo 8 de febrero, de 7:00 a 7:59 p. m.
- La métrica llega a 6,2 millones. Falta confirmar con el equipo si cuenta tiendas únicas o combinaciones de tienda y zona.
