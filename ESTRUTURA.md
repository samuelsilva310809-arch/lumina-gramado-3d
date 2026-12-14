# Lúmina Gramado — estrutura do projeto (Casa 3D Studio)

Publicado como página estática. Sem etapa de compilação para o código do app: `public/app/*.js` são os mesmos arquivos de `src/`, legíveis.

```
public/
  index.html              interface (HTML + CSS) e importmap
  app/                    código do projeto (ES modules, legível)
    main.js               inicialização, interface, seleção de unidades, cenas, modos do apartamento
    lighting.js           períodos do dia (sol, céu, exposição, IBL) + fallback de ambiente
    camanim.js            animações de câmera com cancelamento (uma por vez; promessas nunca ficam pendentes)
    nav.js                grade de navegação a pé + A* (rotas sem atravessar paredes/móveis)
    tour.js               tour guiado (iniciar, pausar, continuar, encerrar)
    building.js           volumetria do edifício, fachada e entorno de referência
    interior.js           construção dos interiores a partir das plantas
    furniture.js          mobiliário procedural (ilustrativo)
    materials.js          materiais e texturas
    geom.js               utilitários de geometria
    plans.js              plantas transcritas (101, 103, 109, 403)
    data.js               dados comerciais oficiais (site Irmãos Kunst)
  vendor/three/           Three.js r170 + addons usados (licença MIT em LICENSE.txt)
  tex/  img/  fonts/      texturas, imagens oficiais, fontes
```

Atualizar: editar `src/`, rodar `./build.sh` (copia `src/` para `public/app/` e os arquivos do Three.js para `public/vendor/`).

Diagnóstico no console do navegador:
- `__lumina.auditRooms()` dentro de um apartamento: câmera de cada ambiente (dentro da planta, folga de paredes/móveis, alcançável a pé) e móveis atravessando paredes.
- `__lumina.tour.state`, `__lumina.anim.active`, `__lumina.lighting.key`.
