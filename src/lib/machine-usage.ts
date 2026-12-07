import "server-only";

import { readFile, statfs } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import type { MachineUsage } from "@/lib/types";

/**
 * Uso da máquina onde o painel está rodando.
 *
 * Dentro de um container, `os` e `/proc` continuam mostrando os números do HOST, não os do
 * container: conferido na VPS, onde `os.cpus()`, `os.totalmem()`, `/proc/meminfo` e o uptime
 * batem com o que o `free` e o `nproc` dizem lá fora. Por isso não é preciso montar o socket
 * do Docker -- que daria ao painel poder de root sobre a máquina inteira só para desenhar
 * três barras.
 *
 * O preço disso é que são os números da máquina, não os deste serviço. Uso por container
 * exigiria o socket do Docker (ou um proxy só-leitura na frente dele).
 */

/** Soma dos tempos de CPU desde o boot, por modo. O uso sai da diferença entre duas leituras. */
type AmostraCpu = { ocupado: number; total: number; em: number };
let amostraAnterior: AmostraCpu | null = null;

function lerCpu(): AmostraCpu {
  let ocupado = 0;
  let total = 0;
  for (const nucleo of os.cpus()) {
    const t = nucleo.times;
    ocupado += t.user + t.nice + t.sys + t.irq;
    total += t.user + t.nice + t.sys + t.irq + t.idle;
  }
  return { ocupado, total, em: Date.now() };
}

const espera = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Percentual de CPU entre esta leitura e a anterior.
 *
 * Com o painel consultando de poucos em poucos segundos, a diferença cobre justamente esse
 * intervalo. Na primeira vez não existe anterior, e uma média desde o boot não diria nada
 * sobre agora -- então essa primeira leitura mede uma janela curta de verdade.
 */
async function usoDeCpu() {
  let anterior = amostraAnterior;
  if (!anterior || Date.now() - anterior.em > 60_000) {
    anterior = lerCpu();
    await espera(200);
  }
  const atual = lerCpu();
  amostraAnterior = atual;

  const total = atual.total - anterior.total;
  const ocupado = atual.ocupado - anterior.ocupado;
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, (ocupado / total) * 100));
}

/**
 * Memória realmente disponível.
 *
 * `os.freemem()` conta só o que está livre, e trata como ocupado o cache que o Linux devolve
 * assim que alguém precisar -- o que faz a máquina parecer mais cheia do que está. O
 * `MemAvailable` do `/proc/meminfo` é a estimativa do próprio kernel do que dá para usar, e é
 * o número que o `free` mostra como "available". Fora do Linux não existe, e aí vale o
 * `os.freemem()`.
 */
async function memoria() {
  const total = os.totalmem();
  try {
    const bruto = await readFile("/proc/meminfo", "utf8");
    const disponivelKb = /^MemAvailable:\s+(\d+) kB$/m.exec(bruto)?.[1];
    if (disponivelKb) {
      const disponivel = Number(disponivelKb) * 1024;
      return { total, disponivel, estimado: false };
    }
  } catch {
    // Sem /proc (Windows, macOS): cai no os.freemem().
  }
  return { total, disponivel: os.freemem(), estimado: true };
}

/**
 * Onde medir o disco.
 *
 * MACHINE_DISK_PATH manda. Sem ela, no Linux é a raiz -- dentro do container, o `statfs` da
 * raiz responde pelo disco do host, porque o overlay fica em cima dele. No Windows, a raiz da
 * unidade onde o painel está.
 */
function caminhoDoDisco() {
  const ajuste = process.env.MACHINE_DISK_PATH?.trim();
  if (ajuste) return path.resolve(ajuste);
  return process.platform === "win32" ? path.parse(process.cwd()).root : "/";
}

async function disco() {
  const alvo = caminhoDoDisco();
  try {
    const fs = await statfs(/* turbopackIgnore: true */ alvo);
    // bavail, não bfree: o que sobra para quem não é root. É o espaço que o painel tem.
    return { caminho: alvo, total: fs.blocks * fs.bsize, livre: fs.bavail * fs.bsize, disponivel: true };
  } catch {
    return { caminho: alvo, total: 0, livre: 0, disponivel: false };
  }
}

export async function readMachineUsage(): Promise<MachineUsage> {
  const [cpuPercent, mem, dsk] = await Promise.all([usoDeCpu(), memoria(), disco()]);

  // No Windows o loadavg é sempre [0,0,0]; melhor não mostrar do que mostrar zero como se
  // fosse medida.
  const carga = process.platform === "linux" ? os.loadavg() : null;

  // `os.hostname()` não entra aqui de propósito: é o único valor que o container NÃO herda do
  // host -- ele devolve o id do container. Mostrá-lo ao lado do uptime e da memória da
  // máquina faria o painel parecer dizer que aquele id é o servidor.
  return {
    medidoEm: new Date().toISOString(),
    plataforma: `${os.type()} ${os.release()}`,
    uptimeSegundos: Math.round(os.uptime()),
    cpu: {
      nucleos: os.cpus().length,
      usoPercent: Math.round(cpuPercent * 10) / 10,
      carga: carga ? carga.map((valor) => Math.round(valor * 100) / 100) : null,
    },
    memoria: {
      totalBytes: mem.total,
      disponivelBytes: mem.disponivel,
      usoPercent: mem.total ? Math.round(((mem.total - mem.disponivel) / mem.total) * 1000) / 10 : 0,
      estimado: mem.estimado,
    },
    disco: {
      caminho: dsk.caminho,
      totalBytes: dsk.total,
      livreBytes: dsk.livre,
      usoPercent: dsk.total ? Math.round(((dsk.total - dsk.livre) / dsk.total) * 1000) / 10 : 0,
      disponivel: dsk.disponivel,
    },
  };
}
