// LÚMINA GRAMADO — dados do empreendimento
// Fonte oficial: https://irmaoskunst.com.br/empreendimento/22/lumina-gramado (consultado em dez/2026)
// Regra: nada aqui é inventado. Onde a informação não foi publicada, o campo diz "pendente".

export const BUILDING = {
  name: 'Lúmina',
  city: 'Gramado · RS',
  developer: 'Irmãos Kunst',
  address: 'Rua São Pedro, 1441 · Centro · Gramado/RS',
  corner: 'Esquina com a Av. Borges de Medeiros, em frente à rótula',
  delivery: 'Março de 2029 (previsão divulgada)',
  site: 'https://irmaoskunst.com.br/empreendimento/22/lumina-gramado',
  common: ['Mix de lojas', 'Hall decorado', 'Jardim de inverno', 'Pomar', 'Horta de chás', 'Bike sharing'],
  features: [
    'Acesso com reconhecimento facial',
    'Sistema de câmeras de vigilância instalado',
    'Portão da garagem automatizado',
    'Esquadrias externas com vidro duplo termoacústico',
    'Persiana motorizada nos dormitórios',
    'Piso vinílico madeirado e porcelanato',
    'Preparação para calefação',
    'Espera para lareira',
    'Churrasqueira',
    'Previsão de splits na sala e nos dormitórios',
    'Fechadura eletrônica no acesso dos apartamentos',
    'Medição individualizada de água, gás e energia',
  ],
};

// Tipologias publicadas. area = área privativa do apartamento (sem box). box = área do box padrão.
export const TYPES = {
  // itens e vagas conforme o texto de cada bloco do site oficial (conferido em 13/12/2026)
  t01: { label: '3 suítes', suites: 3, vagas: 1, plan: 'img/planta-01.webp', items: ['3 suítes', 'Amplo living com espera para lareira', 'Sacada', 'Cozinha com churrasqueira', 'Área de serviço', 'Lavabo', '1 vaga de garagem'] },
  t02: { label: '2 suítes', suites: 2, vagas: 1, plan: 'img/planta-02.webp', items: ['2 suítes', 'Amplo living com espera para lareira', 'Sacada', 'Cozinha com churrasqueira', 'Área de serviço', 'Lavabo', '1 vaga de garagem'] },
  t03: { label: '2 suítes · rótula', suites: 2, vagas: 1, plan: 'img/planta-03.webp', items: ['2 suítes', 'Amplo living com espera para lareira', 'Sacada', 'Cozinha com churrasqueira', 'Área de serviço', 'Lavabo', '1 vaga de garagem'] },
  t07: { label: '2 suítes · oeste', suites: 2, vagas: 1, plan: 'img/planta-02.webp', items: ['2 suítes', 'Amplo living com espera para lareira', 'Sacada', 'Cozinha com churrasqueira', 'Área de serviço', 'Lavabo', '1 vaga de garagem'] },
  t08: { label: '2 suítes · sul', suites: 2, vagas: 1, plan: 'img/planta-08.webp', items: ['2 suítes', 'Amplo living com espera para lareira', 'Sacada', 'Cozinha com churrasqueira', 'Área de serviço', 'Lavabo', '1 vaga de garagem'] },
  t09: { label: '1 suíte', suites: 1, vagas: 1, plan: 'img/planta-09.webp', items: ['1 suíte', 'Amplo living com espera para lareira', 'Sacada', 'Cozinha com churrasqueira', 'Área de serviço', 'Lavabo', '1 vaga de garagem'] },
  t501: { label: '1 suíte · oeste', suites: 1, vagas: 1, plan: 'img/planta-501.webp', items: ['1 suíte', 'Amplo living com espera para lareira', 'Sacada', 'Cozinha com churrasqueira', 'Área de serviço', 'Lavabo', '1 vaga de garagem'] },
  t401: { label: 'Cobertura duplex · 3 suítes', suites: 3, vagas: 1, plan: 'img/planta-401.webp', items: ['Cobertura duplex', '3 amplas suítes', 'Amplo living com espera para lareira', 'Sacada', 'Cozinha com churrasqueira', 'Área de serviço', 'Lavabo', '1 vaga de garagem'] },
  t403: { label: 'Cobertura duplex · 3 suítes', suites: 3, vagas: 2, plan: 'img/planta-403.webp', items: ['Cobertura duplex', '3 amplas suítes', 'Amplo living com espera para lareira', 'Sacada', 'Cozinha com churrasqueira', 'Área de serviço', 'Lavabo', '2 vagas de garagem'] },
  t404: { label: 'Cobertura duplex · 3 suítes', suites: 3, vagas: 2, plan: 'img/planta-403.webp', items: ['Cobertura duplex', '3 amplas suítes', 'Amplo living com espera para lareira', 'Sacada', 'Cozinha com churrasqueira', 'Área de serviço', 'Lavabo', '2 vagas de garagem'] },
};
export const VAGA_EXTRA = 'Opção de vaga extra e de depósito privativo junto à vaga (conforme o site).';

// Unidades publicadas (38 identificadas no site oficial).
// orient = como o site descreve a frente. model = unidade com interior 3D desta demonstração.
const U = (id, floor, type, area, orient, extra = {}) => ({ id: String(id), num: String(id), floor, type, area, box: extra.box ?? 12.5, orient, ...extra });
export const UNITS = [];
for (const f of [1, 2, 3]) {
  UNITS.push(
    U(f * 100 + 1, f, 't01', 117.04, 'Frente para a Rua São Pedro (Leste)'),
    U(f * 100 + 2, f, 't02', 82.60, 'Frente para a Rua São Pedro (Leste)'),
    U(f * 100 + 3, f, 't03', 89.93, 'Frente para a rótula da Av. Borges (Leste)'),
    U(f * 100 + 4, f, 't03', 89.76, 'Frente para a rótula da Av. Borges (Nordeste)'),
    U(f * 100 + 5, f, 't03', 89.20, 'Frente para a rótula da Av. Borges (Nordeste)'),
    U(f * 100 + 6, f, 't03', 93.36, 'Frente para a rótula da Av. Borges (Nordeste)'),
    U(f * 100 + 7, f, 't07', 81.13, 'Lateral (Oeste)'),
    U(f * 100 + 8, f, 't08', 86.97, 'Lateral (Sul)'),
    U(f * 100 + 9, f, 't09', 62.35, 'Lateral (Sul)'),
  );
}
UNITS.push(
  U(401, 4, 't401', 126.96, 'Frente para a Rua São Pedro (Leste)', { duplex: true }),
  U(402, 4, 't02', 82.60, 'Frente para a Rua São Pedro (Leste)'),
  U(403, 4, 't403', 143.65, 'Frente para a rótula da Av. Borges (Leste)', { duplex: true, box: 25 }),
  U(404, 4, 't404', 141.61, 'Frente para a rótula da Av. Borges (Nordeste)', { duplex: true, box: 25 }),
  U(406, 4, 't03', 93.36, 'Frente para a rótula da Av. Borges (Nordeste)'),
  U(407, 4, 't07', 81.13, 'Lateral (Oeste)'),
  U(408, 4, 't08', 86.97, 'Lateral (Sul)'),
  U(409, 4, 't09', 62.35, 'Lateral (Sul)'),
  U(501, 5, 't501', 73.21, 'Lateral (Oeste)'),
  U(502, 5, 't07', 81.13, 'Lateral (Oeste)'),
  U(504, 5, 't09', 62.35, 'Lateral (Sul)'),
);
// planta oficial individual publicada para estas tipologias (imagem):
export const PLAN_NOTE = {
  t03: 'O site publica uma única planta para o grupo 103 a 106 (e 206, 306, 406), desenhada para a 103. As áreas variam entre 89,20 e 93,36 m².',
  t07: 'O site apresenta as unidades 107, 207, 307, 407 e 502 no mesmo bloco das 102/202/302/402, com uma única planta. A distribuição exata da 107 pode diferir (espelhamento).',
  t404: 'O site apresenta a 404 no mesmo bloco da 403, com uma única planta (desenhada para a 403). A 404 tem 141,61 m² privativos.',
  t09: 'A 504 está no mesmo bloco das unidades 109 a 409, com a mesma planta.',
};

// Unidades com interior 3D nesta demonstração
export const MODELED = {
  '101': 'p01',
  '103': 'p03',
  '109': 'p09',
  '403': 'p403',
};
export const MISSING = {
  '106': 'A unidade 106 não tem planta individual publicada. O site mostra uma planta para o grupo 103–106; a demonstração modela a 103, que é a unidade desenhada nessa planta.',
};

export const NOTES = [
  'Plantas dos interiores transcritas das plantas humanizadas oficiais publicadas no site (sem cotas). Precisão estimada de ±10 a 15 cm.',
  'Mobiliário e decoração são ambientação ilustrativa, seguindo as plantas humanizadas e as imagens oficiais.',
  'A planta do pavimento-tipo, a fachada completa e o terreno não foram publicados: a volumetria do edifício, a posição das unidades no pavimento e o entorno são aproximações de referência.',
  'Lareira: o memorial prevê "espera para lareira". A lareira acesa é uma ambientação ilustrativa.',
  'Vistas das sacadas: representação aproximada do entorno, não fotografia real da vista.',
  'Nenhum preço ou disponibilidade comercial é exibido.',
];
