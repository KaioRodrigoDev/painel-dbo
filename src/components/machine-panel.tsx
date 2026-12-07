"use client";

import { useCallback, useEffect, useState } from "react";
import type { MachineUsage } from "@/lib/types";

const INTERVALO_MS = 5000;

function formatarBytes(bytes: number) {
  if (!bytes) return "—";
  const unidades = ["B", "KB", "MB", "GB", "TB"];
  let valor = bytes;
  let indice = 0;
  while (valor >= 1024 && indice < unidades.length - 1) {
    valor /= 1024;
    indice += 1;
  }
  return `${valor.toFixed(valor >= 100 || indice <= 1 ? 0 : 1)} ${unidades[indice]}`;
}

function formatarTempo(segundos: number) {
  const dias = Math.floor(segundos / 86400);
  const horas = Math.floor((segundos % 86400) / 3600);
  const minutos = Math.floor((segundos % 3600) / 60);
  if (dias) return `${dias}d ${horas}h`;
  if (horas) return `${horas}h ${minutos}min`;
  return `${minutos}min`;
}

/** Verde até 70%, âmbar até 90%, vermelho acima — o mesmo corte nos três medidores. */
const faixa = (percent: number) => (percent >= 90 ? "critico" : percent >= 70 ? "atencao" : "");

/**
 * Um medidor no mesmo formato dos cartões do topo da Visão geral: ícone, rótulo, número
 * grande e uma linha de detalhe. A barra entra entre o número e o detalhe.
 */
function Medidor({ titulo, icone, cor, percent, detalhe, aviso }: {
  titulo: string; icone: string; cor: string; percent: number; detalhe: string; aviso?: string;
}) {
  const estado = faixa(percent);
  return <div className={`overviewStat machineStat ${estado}`}>
    <span className={`overviewStatIcon ${cor}`}>{icone}</span>
    <span className="overviewStatText">
      <small>{titulo}</small>
      <strong>{percent.toFixed(percent >= 10 ? 0 : 1)}%</strong>
      <span className="machineBar" role="meter" aria-valuenow={Math.round(percent)} aria-valuemin={0} aria-valuemax={100} aria-label={titulo}>
        <i style={{ width: `${Math.min(100, Math.max(0, percent))}%` }} />
      </span>
      <em>{detalhe}{aviso && <u title={aviso}> ⓘ</u>}</em>
    </span>
  </div>;
}

/**
 * Uso da máquina onde o painel roda.
 *
 * São os números do host, não os deste container: dentro do Docker o `os` e o `/proc` seguem
 * mostrando a máquina inteira. Uso por serviço exigiria o socket do Docker, que daria ao
 * painel poder de root sobre o host.
 */
export function MachinePanel() {
  const [dados, setDados] = useState<MachineUsage | null>(null);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async (signal?: AbortSignal) => {
    try {
      const resposta = await fetch("/api/machine", { cache: "no-store", signal });
      const corpo = await resposta.json();
      if (!resposta.ok) throw new Error(corpo.error ?? "Falha ao ler o uso da máquina.");
      setDados(corpo as MachineUsage);
      setErro("");
    } catch (causa) {
      if (causa instanceof DOMException && causa.name === "AbortError") return;
      setErro(causa instanceof Error ? causa.message : "Falha ao ler o uso da máquina.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const primeira = window.setTimeout(() => void carregar(controller.signal), 0);
    const relogio = window.setInterval(() => void carregar(controller.signal), INTERVALO_MS);
    return () => { window.clearTimeout(primeira); window.clearInterval(relogio); controller.abort(); };
  }, [carregar]);

  const memoriaUsada = dados ? dados.memoria.totalBytes - dados.memoria.disponivelBytes : 0;
  const discoUsado = dados ? dados.disco.totalBytes - dados.disco.livreBytes : 0;

  return <section className="contentPanel machinePanel">
    <div className="machineHeader">
      <div>
        <span className="overviewKicker">INFRAESTRUTURA</span>
        <h2>Máquina</h2>
      </div>
      {dados && <span className="machineMeta">
        {dados.plataforma} · de pé há {formatarTempo(dados.uptimeSegundos)}
        {dados.cpu.carga && <b title="Média de carga de 1, 5 e 15 minutos"> · carga {dados.cpu.carga.map((v) => v.toFixed(2)).join(" ")}</b>}
      </span>}
    </div>

    {erro && <div className="errorBanner" role="alert"><strong>Indisponível</strong><span>{erro}</span></div>}

    {!dados && !erro && <div className="machineLoading"><span className="spinner" /> Medindo CPU, memória e disco...</div>}

    {dados && <div className="machineStats">
      <Medidor
        titulo="CPU"
        icone="◴"
        cor=""
        percent={dados.cpu.usoPercent}
        detalhe={`${dados.cpu.nucleos} ${dados.cpu.nucleos === 1 ? "núcleo" : "núcleos"}${dados.cpu.carga ? ` · média de 1 min ${dados.cpu.carga[0].toFixed(2)}` : ""}`}
      />
      <Medidor
        titulo="MEMÓRIA"
        icone="▤"
        cor="blue"
        percent={dados.memoria.usoPercent}
        detalhe={`${formatarBytes(memoriaUsada)} de ${formatarBytes(dados.memoria.totalBytes)} · ${formatarBytes(dados.memoria.disponivelBytes)} livres`}
        aviso={dados.memoria.estimado ? "Sem /proc nesta máquina: o cache reaproveitável conta como ocupado, então o número tende a exagerar." : undefined}
      />
      {dados.disco.disponivel
        ? <Medidor
            titulo="DISCO"
            icone="▣"
            cor="gold"
            percent={dados.disco.usoPercent}
            detalhe={`${formatarBytes(discoUsado)} de ${formatarBytes(dados.disco.totalBytes)} · ${formatarBytes(dados.disco.livreBytes)} livres`}
          />
        : <div className="overviewStat machineStat">
            <span className="overviewStatIcon gold">▣</span>
            <span className="overviewStatText"><small>DISCO</small><strong>—</strong><em>Não foi possível medir {dados.disco.caminho}</em></span>
          </div>}
    </div>}
  </section>;
}
