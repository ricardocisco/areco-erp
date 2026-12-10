import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fakerPT_BR as faker } from '@faker-js/faker';

faker.seed(2026);

const outputDir = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'data', 'mock');

const RAMOS = [
  { ramo: 'Posto de combustível', quantidade: 18, prefixos: ['Auto Posto', 'Posto'], limiteMil: [20, 150] },
  { ramo: 'Supermercado', quantidade: 22, prefixos: ['Supermercado', 'Mercado'], limiteMil: [30, 250] },
  { ramo: 'Farmácia', quantidade: 16, prefixos: ['Farmácia', 'Drogaria'], limiteMil: [10, 80] },
  { ramo: 'Construtora', quantidade: 14, prefixos: ['Construtora'], limiteMil: [50, 400] },
  { ramo: 'Transportadora', quantidade: 18, prefixos: ['Transportadora', 'Transportes'], limiteMil: [20, 180] },
  { ramo: 'Restaurante', quantidade: 20, prefixos: ['Restaurante', 'Cantina'], limiteMil: [5, 40] },
  { ramo: 'Indústria metalúrgica', quantidade: 16, prefixos: ['Metalúrgica', 'Indústria Metalúrgica'], limiteMil: [80, 500] },
  { ramo: 'Oficina mecânica', quantidade: 16, prefixos: ['Oficina Mecânica', 'Auto Center'], limiteMil: [5, 50] },
];

const SUFIXOS = ['Ltda', 'S.A.', 'ME', 'Comércio Ltda'];

const SITUACOES = [
  { weight: 75, value: 'Ativo' },
  { weight: 18, value: 'Inativo' },
  { weight: 7, value: 'Bloqueado' },
];

const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

const PERIODOS = [
  { ano: 2026, mes: 9, ateDia: 30 },
  { ano: 2026, mes: 10, ateDia: 31 },
  { ano: 2026, mes: 11, ateDia: 30 },
  { ano: 2026, mes: 12, ateDia: 10 },
];

const pad = (n) => String(n).padStart(2, '0');
const isoDate = (ano, mes, dia) => `${ano}-${pad(mes)}-${pad(dia)}`;
const daysInMonth = (ano, mes) => new Date(Date.UTC(ano, mes, 0)).getUTCDate();
const money = (min, max) => faker.number.float({ min, max, fractionDigits: 2 });
const plainAscii = (text) =>
  text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, '');

function uniqueValue(used, create) {
  let value = create();
  while (used.has(value)) value = create();
  used.add(value);
  return value;
}

function randomCnpj() {
  const n = (size) => faker.string.numeric(size);
  return `${n(2)}.${n(3)}.${n(3)}/0001-${n(2)}`;
}

function contactPerson(emailsUsed) {
  const firstName = faker.person.firstName();
  const lastName = faker.person.lastName();
  const middle = faker.datatype.boolean({ probability: 0.4 }) ? ` ${faker.person.lastName()}` : '';
  const contato = `${firstName}${middle} ${lastName}`;
  const email = uniqueValue(emailsUsed, () => {
    const local = plainAscii(faker.internet.username({ firstName, lastName }));
    return `${local}@exemplo.com.br`;
  });
  return { contato, email };
}

function buildClientes() {
  const razoesUsadas = new Set();
  const emailsUsados = new Set();
  const semCodigo = RAMOS.flatMap(({ ramo, quantidade, prefixos, limiteMil }) =>
    Array.from({ length: quantidade }, () => {
      const razaoSocial = uniqueValue(
        razoesUsadas,
        () => `${faker.helpers.arrayElement(prefixos)} ${faker.person.lastName()} ${faker.helpers.arrayElement(SUFIXOS)}`,
      );
      const { contato, email } = contactPerson(emailsUsados);
      return {
        razaoSocial,
        cnpj: randomCnpj(),
        ramo,
        cidade: `${faker.location.city()}/${faker.location.state({ abbreviated: true })}`,
        situacao: faker.helpers.weightedArrayElement(SITUACOES),
        contato,
        telefone: faker.phone.number({ style: 'national' }),
        email,
        clienteDesde: faker.date.between({ from: '2015-01-01T00:00:00.000Z', to: '2026-10-31T23:59:59.000Z' }).toISOString().slice(0, 10),
        limiteCredito: faker.number.int({ min: limiteMil[0], max: limiteMil[1] }) * 1000,
      };
    }),
  );
  return faker.helpers.shuffle(semCodigo).map((cliente, index) => ({ codigo: `C-${1001 + index}`, ...cliente }));
}

function buildLancamentos(clientes) {
  const transportadoras = clientes.filter((c) => c.ramo === 'Transportadora');
  const lancamentos = [];

  for (const { ano, mes, ateDia } of PERIODOS) {
    const ultimoDia = daysInMonth(ano, mes);
    const mesAnterior = MESES[(mes + 10) % 12];
    const doMes = [];
    const add = (dia, tipo, categoria, descricao, valor, centroCusto) =>
      doMes.push({ data: isoDate(ano, mes, dia), tipo, categoria, descricao, valor, centroCusto });
    const anyDay = () => faker.number.int({ min: 1, max: ultimoDia });
    const repeat = (min, max, create) => {
      const total = faker.number.int({ min, max });
      for (let i = 0; i < total; i++) create();
    };

    repeat(28, 36, () =>
      add(anyDay(), 'Receita', 'Venda de mercadorias', `NF-e ${faker.number.int({ min: 10000, max: 99999 })} · ${faker.helpers.arrayElement(clientes).razaoSocial}`, money(12000, 58000), 'Comercial'),
    );
    repeat(6, 10, () =>
      add(anyDay(), 'Receita', 'Prestação de serviços', `NFS-e ${faker.number.int({ min: 1000, max: 9999 })} · ${faker.helpers.arrayElement(clientes).razaoSocial}`, money(4000, 22000), 'Serviços'),
    );
    add(15, 'Receita', 'Receitas financeiras', 'Juros recebidos de clientes', money(800, 3500), 'Financeiro');
    add(ultimoDia, 'Receita', 'Receitas financeiras', 'Rendimento de aplicação financeira', money(3000, 9000), 'Financeiro');

    add(5, 'Despesa', 'Folha de pagamento', `Salários de ${mesAnterior}`, money(210000, 235000), 'Administrativo');
    add(20, 'Despesa', 'Folha de pagamento', 'Adiantamento salarial', money(80000, 92000), 'Administrativo');
    repeat(14, 20, () =>
      add(anyDay(), 'Despesa', 'Fornecedores', `NF-e ${faker.number.int({ min: 10000, max: 99999 })} · ${faker.company.name()}`, money(12000, 38000), 'Operações'),
    );
    add(10, 'Despesa', 'Impostos', 'ISS', money(4000, 7000), 'Financeiro');
    add(20, 'Despesa', 'Impostos', 'ICMS a recolher', money(55000, 70000), 'Financeiro');
    add(25, 'Despesa', 'Impostos', 'PIS/COFINS', money(30000, 38000), 'Financeiro');
    add(5, 'Despesa', 'Aluguel', 'Aluguel do galpão e do escritório', 38500, 'Administrativo');
    add(12, 'Despesa', 'Energia e utilidades', 'Energia elétrica', money(14000, 19000), 'Operações');
    add(15, 'Despesa', 'Energia e utilidades', 'Água e esgoto', money(2200, 3200), 'Operações');
    add(18, 'Despesa', 'Energia e utilidades', 'Telefonia e internet', money(3800, 4600), 'Administrativo');
    repeat(5, 8, () =>
      add(anyDay(), 'Despesa', 'Fretes', `CT-e ${faker.number.int({ min: 100000, max: 999999 })} · ${faker.helpers.arrayElement(transportadoras).razaoSocial}`, money(3000, 11000), 'Logística'),
    );
    repeat(2, 3, () =>
      add(anyDay(), 'Despesa', 'Marketing', faker.helpers.arrayElement(['Anúncios em buscadores', 'Feira do setor', 'Material de ponto de venda', 'Patrocínio regional']), money(4000, 14000), 'Comercial'),
    );
    add(15, 'Despesa', 'Despesas financeiras', 'Juros de antecipação de recebíveis', money(2500, 7000), 'Financeiro');
    add(28, 'Despesa', 'Despesas financeiras', 'Tarifas bancárias', money(900, 1600), 'Financeiro');

    const ateLimite = doMes.filter((l) => Number(l.data.slice(8)) <= ateDia);
    const receitas = ateLimite.filter((l) => l.tipo === 'Receita').reduce((s, l) => s + l.valor, 0);
    const despesas = ateLimite.filter((l) => l.tipo === 'Despesa').reduce((s, l) => s + l.valor, 0);
    if (ateDia === ultimoDia && receitas <= despesas) {
      throw new Error(`Resultado de ${mes}/${ano} não ficou positivo. Ajuste as faixas de valores.`);
    }
    console.log(`${pad(mes)}/${ano}: ${ateLimite.length} lançamentos · receitas ${receitas.toFixed(2)} · despesas ${despesas.toFixed(2)} · resultado ${(receitas - despesas).toFixed(2)}`);
    lancamentos.push(...ateLimite);
  }

  return lancamentos
    .map((l, ordem) => ({ l, ordem }))
    .sort((a, b) => a.l.data.localeCompare(b.l.data) || a.ordem - b.ordem)
    .map(({ l }, index) => ({ id: `L-${String(index + 1).padStart(5, '0')}`, ...l }));
}

const clientes = buildClientes();
const lancamentos = buildLancamentos(clientes);

mkdirSync(outputDir, { recursive: true });
writeFileSync(resolve(outputDir, 'clientes.json'), `${JSON.stringify(clientes, null, 2)}\n`);
writeFileSync(resolve(outputDir, 'lancamentos.json'), `${JSON.stringify(lancamentos, null, 2)}\n`);
console.log(`${clientes.length} clientes e ${lancamentos.length} lançamentos gravados em src/data/mock.`);
