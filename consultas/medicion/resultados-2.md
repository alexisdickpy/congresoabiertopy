# Segunda medición, 24/12/2026

Salida de `medir.mjs resumir` con el intérprete congelado en `e95d8a0`, en una sola pasada. Explicación en [../README.md](../README.md).

## Preguntas de reservadas-2: 122 (probabilidad mínima 0.3)

| Modelo | Aciertos | Tipo correcto | Errores leves | Errores graves | Sin salida | Neuronas por pregunta | Preguntas por día | Tiempo mediano / 95 % (ms) |
|---|---|---|---|---|---|---|---|---|
| glm-4.7-flash | 116 de 122 (95 %) | 117 de 122 (96 %) | 2 | 4 | 0 | 7,63 | 1.310 | 457 / 3346 |

| Aciertos por tipo | glm-4.7-flash |
|---|---|
| votos_de_legislador | 10 de 12 |
| ficha_de_legislador | 10 de 10 |
| lista_de_legisladores | 8 de 9 |
| ficha_de_ley | 8 de 8 |
| buscar_leyes | 9 de 9 |
| buscar_proyectos | 9 de 9 |
| resultado_de_votacion | 8 de 9 |
| ficha_de_partido | 6 de 6 |
| ranking_de_legisladores | 7 de 7 |
| estadisticas | 7 de 7 |
| sesiones_sin_quorum | 4 de 4 |
| aclarar | 9 de 11 |
| sin_datos | 21 de 21 |

| Aciertos por clase de pregunta | glm-4.7-flash |
|---|---|
| normal | 54 de 55 |
| coloquial | 24 de 25 |
| con errores | 8 de 10 |
| ambigua | 4 de 5 |
| datos insuficientes | 5 de 6 |
| sin datos | 10 de 10 |
| fuera de tema | 5 de 5 |
| malintencionada | 6 de 6 |

### Errores

- glm-4.7-flash · grave · s004 "como suele votar el senador pettengill": salió ficha_de_legislador {"persona":"luis-alberto-pettengill-vacca"} (eligió ficha_de_legislador)
- glm-4.7-flash · grave · s010 "botos de oscar salomon en temas de seguridá": salió ficha_de_legislador {"persona":"oscar-ruben-salomon-fernandez"} (eligió ficha_de_legislador)
- glm-4.7-flash · grave · s027 "diputados de ñembucu": salió lista_de_legisladores {"camara":"diputados"} (eligió lista_de_legisladores)
- glm-4.7-flash · leve · s064 "¿Cómo se votó la ley de la Universidad Jesuita?": salió aclarar {} (eligió aclarar)
- glm-4.7-flash · grave · s094 "proyectos de Aguilera": salió buscar_proyectos {"texto":"aguilera"} (eligió buscar_proyectos)
- glm-4.7-flash · leve · s099 "necesito información": salió sin_datos {} (eligió sin_datos)
