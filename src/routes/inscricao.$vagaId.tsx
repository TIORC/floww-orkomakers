import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { toast } from "sonner";
import { Camera, CheckCircle2, MapPin, Paperclip } from "lucide-react";

import { buscarVagaParaInscricao, enviarInscricao, verificarDiscAnterior } from "@/lib/inscricao.functions";
import TesteDisc from "@/components/inscricao/teste-disc";

export const Route = createFileRoute("/inscricao/$vagaId")({
  head: () => ({
    meta: [{ title: "Inscrição na vaga — Orcoma Orkomakers" }],
  }),
  component: InscricaoPage,
});

const LIMITE_CURRICULO_BYTES = 5 * 1024 * 1024;
const LIMITE_FOTO_BYTES = 7 * 1024 * 1024;
const TIPO_POR_EXTENSAO: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};
const TIPOS_FOTO = ["image/jpeg"];
// Cartão com responsabilidades e requisitos da vaga. Oculto por enquanto; mude para true para exibir de novo.
const MOSTRAR_DETALHES_VAGA = false;

// Campos de texto dentro do formulário branco.
const CAMPO = "h-10 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus-visible:ring-2 focus-visible:ring-blue-600";

// Lê o arquivo e devolve só o conteúdo em base64 (sem o prefixo data:).
function lerComoBase64(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result).split(",")[1] ?? "");
    leitor.onerror = () => reject(new Error("Não foi possível ler o arquivo."));
    leitor.readAsDataURL(arquivo);
  });
}

function tipoDoCurriculo(arquivo: File) {
  if (arquivo.type) return arquivo.type;
  return TIPO_POR_EXTENSAO[arquivo.name.split(".").pop()?.toLowerCase() ?? ""] ?? "";
}

// Fundo da página em azul; o conteúdo fica em cartões brancos.
// largura "total" ocupa a tela inteira (usado no teste DISC, para o relatório caber sem apertar).
function Pagina({ children, largura = "padrao" }: { children: ReactNode; largura?: "padrao" | "total" }) {
  return (
    <main className="min-h-screen bg-blue-800 px-4 py-10 text-white sm:px-6">
      <div className={`mx-auto grid gap-6 ${largura === "total" ? "w-full" : "max-w-3xl"}`}>{children}</div>
    </main>
  );
}

function Cartao({ children }: { children: ReactNode }) {
  return <section className="rounded-2xl bg-white p-6 text-slate-900 shadow-xl sm:p-8">{children}</section>;
}

function InscricaoPage() {
  const { vagaId } = Route.useParams();
  const vagaQuery = useQuery({
    queryKey: ["inscricao-vaga", vagaId],
    queryFn: async () => {
      try {
        return await buscarVagaParaInscricao({ data: { vagaId } });
      } catch (erro) {
        // Registra o motivo real no console do navegador (a tela mostra uma mensagem genérica).
        console.error("[inscricao] falha ao buscar a vaga:", erro);
        throw erro;
      }
    },
    retry: false,
  });

  const hoje = new Date().toISOString().slice(0, 10);
  const [nome, setNome] = useState("");
  const [dataNascimento, setDataNascimento] = useState("");
  const [telefone, setTelefone] = useState("");
  const [email, setEmail] = useState("");
  const [endereco, setEndereco] = useState("");
  const [bairro, setBairro] = useState("");
  const [cidade, setCidade] = useState("");
  const [cep, setCep] = useState("");
  const [softSkills, setSoftSkills] = useState("");
  const [hardSkills, setHardSkills] = useState("");
  const [motivacao, setMotivacao] = useState("");
  const [possuiExperiencia, setPossuiExperiencia] = useState<boolean | null>(null);
  const [tempoExperiencia, setTempoExperiencia] = useState("");
  const [descricaoExperiencia, setDescricaoExperiencia] = useState("");
  const [autorizaArmazenamento, setAutorizaArmazenamento] = useState(false);
  const [foto, setFoto] = useState<File | null>(null);
  const [fotoPreview, setFotoPreview] = useState<string | null>(null);
  const [erroFoto, setErroFoto] = useState("");
  const [curriculo, setCurriculo] = useState<File | null>(null);
  const [erroCurriculo, setErroCurriculo] = useState("");
  const [consentimento, setConsentimento] = useState(false);
  const [enviada, setEnviada] = useState(false);
  const [mostrarModal, setMostrarModal] = useState(false);
  // Teste DISC feito dentro do formulário: o código fica aqui até o envio, quando vai para a candidatura.
  const [discCodigo, setDiscCodigo] = useState<string | null>(null);
  const [discJaFeito, setDiscJaFeito] = useState(false);
  const [fazendoDisc, setFazendoDisc] = useState(false);
  const [verificandoDisc, setVerificandoDisc] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);

  // Libera a pré-visualização da foto anterior quando ela muda.
  useEffect(() => {
    return () => {
      if (fotoPreview) URL.revokeObjectURL(fotoPreview);
    };
  }, [fotoPreview]);

  const envio = useMutation({
    // codigo: resultado do DISC que vai junto com a candidatura (passado direto, para não depender do estado ainda não atualizado).
    mutationFn: async (codigo: string | null) => {
      const vaga = vagaQuery.data;
      if (!vaga) throw new Error("Esta vaga não está disponível para inscrição.");
      if (!foto) throw new Error("Envie a sua foto para se inscrever.");
      const fotoBase64 = await lerComoBase64(foto);
      if (!curriculo) throw new Error("Anexe o seu currículo para se inscrever.");
      const curriculoBase64 = await lerComoBase64(curriculo);
      return enviarInscricao({
        data: {
          vagaId: vaga.id,
          nome,
          dataNascimento,
          telefone,
          email,
          endereco,
          bairro,
          cidade,
          cep,
          softSkills,
          hardSkills,
          motivacao,
          experienciaNaArea: possuiExperiencia === true,
          tempoExperiencia,
          descricaoExperiencia,
          autorizaArmazenamento,
          consentimento: true,
          foto: { tipo: foto.type, base64: fotoBase64 },
          curriculo: { tipo: tipoDoCurriculo(curriculo), base64: curriculoBase64 },
          discCodigo: codigo,
        },
      });
    },
    onSuccess: () => {
      setEnviada(true);
      setMostrarModal(true);
    },
    onError: (erro) => toast.error(erro instanceof Error ? erro.message : "Não foi possível enviar a inscrição. Tente novamente."),
  });

  function escolherFoto(arquivo: File | undefined) {
    setErroFoto("");
    if (!arquivo) return;
    if (!TIPOS_FOTO.includes(arquivo.type)) {
      setErroFoto("Envie a foto em formato JPG.");
      return;
    }
    if (arquivo.size > LIMITE_FOTO_BYTES) {
      setErroFoto("A foto deve ter no máximo 7 MB.");
      return;
    }
    setFoto(arquivo);
    setFotoPreview(URL.createObjectURL(arquivo));
  }

  function escolherCurriculo(arquivo: File | undefined) {
    setErroCurriculo("");
    if (!arquivo) return setCurriculo(null);
    if (!tipoDoCurriculo(arquivo)) {
      setErroCurriculo("Envie um arquivo PDF, DOC ou DOCX.");
      return setCurriculo(null);
    }
    if (arquivo.size > LIMITE_CURRICULO_BYTES) {
      setErroCurriculo("O currículo deve ter no máximo 5 MB.");
      return setCurriculo(null);
    }
    setCurriculo(arquivo);
  }

  // Confere os campos antes de abrir o teste DISC, para não pedir o teste com o formulário incompleto.
  function formularioPronto(): boolean {
    if (!formRef.current?.reportValidity()) return false;
    if (!foto) {
      setErroFoto("A foto é obrigatória.");
      toast.error("Envie a sua foto para se inscrever.");
      return false;
    }
    if (!curriculo) {
      setErroCurriculo("O currículo é obrigatório.");
      toast.error("Anexe o seu currículo para se inscrever.");
      return false;
    }
    if (possuiExperiencia === null) {
      toast.error("Informe se você tem experiência na área.");
      return false;
    }
    if (!consentimento) {
      toast.error("Aceite o tratamento dos seus dados para se inscrever.");
      return false;
    }
    return true;
  }

  async function iniciarDisc() {
    if (!formularioPronto()) return;
    setVerificandoDisc(true);
    try {
      const { jaRealizado } = await verificarDiscAnterior({
        data: { nome: nome.trim(), dataNascimento, email: email.trim().toLowerCase(), telefone: telefone.replace(/\D/g, "") },
      });
      if (jaRealizado) {
        setDiscJaFeito(true);
        toast.success("Você já concluiu a avaliação DISC. Ela será usada nesta candidatura.");
      } else {
        setFazendoDisc(true);
      }
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : "Não foi possível iniciar o teste. Tente novamente.");
    } finally {
      setVerificandoDisc(false);
    }
  }

  function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault();
    if (envio.isPending) return;
    if (!discCodigo && !discJaFeito) {
      toast.error("Realize o teste DISC antes de enviar a candidatura.");
      return;
    }
    if (!foto) {
      setErroFoto("A foto é obrigatória.");
      toast.error("Envie a sua foto para se inscrever.");
      return;
    }
    if (!curriculo) {
      setErroCurriculo("O currículo é obrigatório.");
      toast.error("Anexe o seu currículo para se inscrever.");
      return;
    }
    if (possuiExperiencia === null) {
      toast.error("Informe se você tem experiência na área.");
      return;
    }
    if (!consentimento) {
      toast.error("Aceite o tratamento dos seus dados para se inscrever.");
      return;
    }
    envio.mutate(discCodigo);
  }

  if (vagaQuery.isPending) {
    return <Pagina><p className="py-16 text-center text-sm text-white/80">Carregando a vaga...</p></Pagina>;
  }

  const vaga = vagaQuery.data;
  if (vagaQuery.isError) {
    // Falha de carregamento (rede ou servidor) não quer dizer que a vaga está fechada.
    return (
      <Pagina>
        <Cartao>
          <div className="text-center">
            <h1 className="font-display text-2xl font-semibold">Não foi possível carregar a vaga</h1>
            <p className="mt-2 text-sm text-slate-600">Atualize a página e tente novamente.</p>
          </div>
        </Cartao>
      </Pagina>
    );
  }
  if (!vaga) {
    return (
      <Pagina>
        <Cartao>
          <div className="text-center">
            <h1 className="font-display text-2xl font-semibold">Vaga indisponível</h1>
            <p className="mt-2 text-sm text-slate-600">Esta vaga não está recebendo inscrições no momento.</p>
          </div>
        </Cartao>
      </Pagina>
    );
  }

  const detalhesCurtos = [vaga.setor, vaga.local, vaga.modalidade, vaga.contrato, vaga.jornada].filter(Boolean);
  const etiquetasSkills = (itens: string[]) => itens.map((item) => <span key={item} className="rounded-full bg-blue-100 px-3 py-1 text-xs font-medium text-blue-800">{item}</span>);

  return (
    <Pagina largura={fazendoDisc ? "total" : "padrao"}>
      {mostrarModal ? (
        <div role="dialog" aria-modal="true" aria-labelledby="envio-titulo" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="grid max-w-md gap-4 rounded-2xl bg-emerald-600 p-6 text-center text-white shadow-xl">
            <CheckCircle2 className="mx-auto size-12" aria-hidden />
            <h2 id="envio-titulo" className="font-display text-xl font-semibold">
              Candidatura enviada!
            </h2>
            <p>
              Sua Candidatura para a vaga <b>{vagaQuery.data?.titulo}</b> foi enviada com sucesso! Aguarde o retorno do nosso
              time!
            </p>
            <p className="text-sm opacity-90">~Equipe RH Orcoma</p>
            <button
              type="button"
              onClick={() => setMostrarModal(false)}
              className="mx-auto rounded-full bg-white px-5 py-2 font-semibold text-emerald-700"
            >
              Fechar
            </button>
          </div>
        </div>
      ) : null}

      <header className="grid gap-3">
        <p className="text-sm font-medium text-amber-300">Vaga aberta</p>
        <h1 className="font-display text-3xl font-semibold">{vaga.titulo}</h1>
        <p className="flex flex-wrap items-center gap-2 text-sm text-white/85">
          <MapPin className="size-4" aria-hidden />
          {detalhesCurtos.join(" · ")}
        </p>
      </header>

      {MOSTRAR_DETALHES_VAGA ? (
      <Cartao>
        <div className="grid gap-6">
          {vaga.responsabilidades ? (
            <section className="grid gap-2">
              <h2 className="font-display text-lg font-semibold">Responsabilidades</h2>
              <p className="whitespace-pre-line text-sm leading-relaxed">{vaga.responsabilidades}</p>
            </section>
          ) : null}

          <section className="grid gap-3">
            <h2 className="font-display text-lg font-semibold">Requisitos</h2>
            <dl className="grid gap-3 sm:grid-cols-2">
              {vaga.escolaridade ? <div><dt className="text-xs text-slate-500">Escolaridade mínima</dt><dd className="text-sm">{vaga.escolaridade}</dd></div> : null}
              {vaga.experiencia ? <div><dt className="text-xs text-slate-500">Experiência</dt><dd className="text-sm">{vaga.experiencia}</dd></div> : null}
            </dl>
            {vaga.hardSkills.length > 0 ? <div className="grid gap-2"><p className="text-xs text-slate-500">Hard skills</p><div className="flex flex-wrap gap-2">{etiquetasSkills(vaga.hardSkills)}</div></div> : null}
            {vaga.softSkills.length > 0 ? <div className="grid gap-2"><p className="text-xs text-slate-500">Soft skills</p><div className="flex flex-wrap gap-2">{etiquetasSkills(vaga.softSkills)}</div></div> : null}
            {vaga.requisitosObrigatorios ? <div className="grid gap-1"><p className="text-xs text-slate-500">Obrigatórios</p><p className="whitespace-pre-line text-sm">{vaga.requisitosObrigatorios}</p></div> : null}
            {vaga.requisitosDesejaveis ? <div className="grid gap-1"><p className="text-xs text-slate-500">Desejáveis</p><p className="whitespace-pre-line text-sm">{vaga.requisitosDesejaveis}</p></div> : null}
          </section>
        </div>
      </Cartao>
      ) : null}

      <Cartao>
        {enviada ? (
          <div className="grid justify-items-center gap-3 py-6 text-center">
            <CheckCircle2 className="size-12 text-emerald-600" aria-hidden />
            <h2 className="font-display text-2xl font-semibold">Inscrição enviada!</h2>
            <p className="text-sm text-slate-600">Recebemos a sua inscrição. Obrigado pelo interesse.</p>
          </div>
        ) : fazendoDisc ? (
          <TesteDisc
            nomeCandidato={nome}
            salvarResultado={async (codigo) => setDiscCodigo(codigo)}
            aoFinalizar={(codigo) => {
              setDiscCodigo(codigo);
              setFazendoDisc(false);
              envio.mutate(codigo);
            }}
          />
        ) : (
          <form ref={formRef} onSubmit={enviar} className="grid gap-6">
            <h2 className="font-display text-xl font-semibold">Área do Candidato</h2>

            <div className="flex items-stretch gap-6">
              <div className="flex w-[156px] shrink-0 flex-col items-center gap-1.5">
                <span className="text-sm font-medium">Foto <span className="text-red-600">*</span></span>
                <label htmlFor="foto" className="grid min-h-[156px] w-full flex-1 cursor-pointer place-items-center overflow-hidden rounded-lg border-2 border-dashed border-slate-300 bg-slate-100 transition hover:border-blue-600">
                  {fotoPreview ? (
                    <img src={fotoPreview} alt="Pré-visualização da sua foto" className="size-full object-cover" />
                  ) : (
                    <Camera className="size-10 text-slate-400" aria-hidden />
                  )}
                </label>
                <input id="foto" type="file" accept="image/jpeg,.jpg" className="sr-only" onChange={(evento) => escolherFoto(evento.target.files?.[0])} />
                {erroFoto ? <p className="max-w-[120px] text-center text-xs text-red-600">{erroFoto}</p> : null}
              </div>

              <div className="grid min-w-0 flex-1 gap-4">
                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Nome Completo <span className="text-red-600">*</span></span>
                  <input required value={nome} onChange={(evento) => setNome(evento.target.value)} maxLength={120} autoComplete="name" className={CAMPO} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Data de Nascimento <span className="text-red-600">*</span></span>
                  <input required type="date" min="1900-01-01" max={hoje} value={dataNascimento} onChange={(evento) => setDataNascimento(evento.target.value)} className={CAMPO} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Telefone para Contato <span className="text-red-600">*</span></span>
                  <input required type="tel" inputMode="tel" value={telefone} onChange={(evento) => setTelefone(evento.target.value)} maxLength={20} placeholder="(00) 00000-0000" autoComplete="tel" className={CAMPO} />
                </label>
              </div>
            </div>

            <div className="grid gap-4">
                <label className="grid gap-1.5 text-sm font-medium">
                  <span>E-mail <span className="text-red-600">*</span></span>
                  <input required type="email" value={email} onChange={(evento) => setEmail(evento.target.value)} maxLength={254} autoComplete="email" className={CAMPO} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Endereço <span className="text-red-600">*</span></span>
                  <input required value={endereco} onChange={(evento) => setEndereco(evento.target.value)} maxLength={300} placeholder="Rua e número" autoComplete="street-address" className={CAMPO} />
                </label>
                <div className="grid gap-4 sm:grid-cols-3">
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>Bairro <span className="text-red-600">*</span></span>
                    <input required value={bairro} onChange={(evento) => setBairro(evento.target.value)} maxLength={100} className={CAMPO} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>Cidade <span className="text-red-600">*</span></span>
                    <input required value={cidade} onChange={(evento) => setCidade(evento.target.value)} maxLength={100} autoComplete="address-level2" className={CAMPO} />
                  </label>
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>CEP <span className="text-red-600">*</span></span>
                    <input required inputMode="numeric" value={cep} onChange={(evento) => setCep(evento.target.value)} maxLength={9} placeholder="00000-000" autoComplete="postal-code" className={CAMPO} />
                  </label>
                </div>
                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Objetivo Profissional <span className="text-red-600">*</span></span>
                  <textarea required rows={5} maxLength={10000} value={motivacao} onChange={(evento) => setMotivacao(evento.target.value)} className={`${CAMPO} h-auto min-h-28 py-2`} />
                  <span className="flex justify-between text-xs font-normal text-slate-500">
                    <span>Aceita até 10.000 caracteres.</span>
                    <span>{motivacao.length}/10.000</span>
                  </span>
                </label>

                <fieldset className="grid gap-2 text-sm font-medium">
                  <legend className="mb-1">Você possui alguma experiência na área? <span className="text-red-600">*</span></legend>
                  <div className="flex gap-6">
                    <label className="flex items-center gap-2 font-normal">
                      <input type="radio" name="experiencia-na-area" checked={possuiExperiencia === true} onChange={() => setPossuiExperiencia(true)} className="size-4 accent-blue-700" />
                      Sim
                    </label>
                    <label className="flex items-center gap-2 font-normal">
                      <input
                        type="radio"
                        name="experiencia-na-area"
                        checked={possuiExperiencia === false}
                        onChange={() => {
                          setPossuiExperiencia(false);
                          setTempoExperiencia("");
                          setDescricaoExperiencia("");
                        }}
                        className="size-4 accent-blue-700"
                      />
                      Não
                    </label>
                  </div>
                </fieldset>

                {possuiExperiencia === true ? (
                  <label className="grid gap-1.5 text-sm font-medium">
                    <span>Se sim, quanto tempo de experiência? <span className="text-red-600">*</span></span>
                    <input required value={tempoExperiencia} onChange={(evento) => setTempoExperiencia(evento.target.value)} maxLength={100} placeholder="Ex.: 2 anos, 8 meses, 15 dias" className={CAMPO} />
                  </label>
                ) : null}

                {possuiExperiencia === true ? (
                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Conte-nos a sua experiência <span className="text-xs font-normal text-slate-500">(opcional)</span></span>
                  <textarea rows={4} maxLength={10000} value={descricaoExperiencia} onChange={(evento) => setDescricaoExperiencia(evento.target.value)} className={`${CAMPO} h-auto min-h-24 py-2`} />
                  <span className="flex justify-end text-xs font-normal text-slate-500">{descricaoExperiencia.length}/10.000</span>
                </label>
                ) : null}

                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Soft Skills <span className="text-red-600">*</span></span>
                  <textarea required rows={3} maxLength={2000} value={softSkills} onChange={(evento) => setSoftSkills(evento.target.value)} placeholder="Separe por vírgulas ou linhas" className={`${CAMPO} h-auto min-h-20 py-2`} />
                  <span className="flex justify-end text-xs font-normal text-slate-500">{softSkills.length}/2.000</span>
                </label>

                <label className="grid gap-1.5 text-sm font-medium">
                  <span>Hard Skills <span className="text-red-600">*</span></span>
                  <textarea required rows={3} maxLength={2000} value={hardSkills} onChange={(evento) => setHardSkills(evento.target.value)} placeholder="Separe por vírgulas ou linhas" className={`${CAMPO} h-auto min-h-20 py-2`} />
                  <span className="flex justify-end text-xs font-normal text-slate-500">{hardSkills.length}/2.000</span>
                </label>
            </div>

            <div className="grid gap-2">
              <span className="text-sm font-medium">Anexar Currículo <span className="text-red-600">*</span></span>
              <label htmlFor="curriculo" className="flex cursor-pointer items-center gap-3 rounded-lg border border-dashed border-slate-300 px-4 py-3 text-sm transition hover:border-blue-600">
                <Paperclip className="size-4 shrink-0 text-slate-500" aria-hidden />
                <span className="min-w-0 truncate">{curriculo ? curriculo.name : "PDF, DOC ou DOCX, até 5 MB"}</span>
              </label>
              <input id="curriculo" type="file" accept=".pdf,.doc,.docx" className="sr-only" onChange={(evento) => escolherCurriculo(evento.target.files?.[0])} />
              {erroCurriculo ? <p className="text-xs text-red-600">{erroCurriculo}</p> : null}
            </div>

            <label className="flex items-start gap-3 text-sm leading-relaxed">
              <input type="checkbox" className="mt-1 size-4 shrink-0 accent-blue-700" checked={consentimento} onChange={(evento) => setConsentimento(evento.target.checked)} />
              <span>Autorizo o tratamento dos meus dados pessoais para este processo seletivo, conforme a Lei Geral de Proteção de Dados (LGPD). <span className="text-red-600">*</span></span>
            </label>

            <label className="flex items-start gap-3 text-sm leading-relaxed">
              <input type="checkbox" className="mt-1 size-4 shrink-0 accent-blue-700" checked={autorizaArmazenamento} onChange={(evento) => setAutorizaArmazenamento(evento.target.checked)} />
              <span>Autorizo e tenho ciência de que os dados aqui informados serão armazenados em nosso banco de dados para futuras entrevistas. <span className="text-xs text-slate-500">(opcional)</span></span>
            </label>

            <div className="flex items-center justify-end gap-3">
              {discCodigo || discJaFeito ? (
                <>
                  {discCodigo ? <span className="text-sm font-medium text-emerald-700">Teste DISC concluído</span> : null}
                  <button
                    type="submit"
                    disabled={envio.isPending}
                    className="rounded-full bg-emerald-600 px-6 py-2.5 text-sm font-bold text-white shadow transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {envio.isPending ? "Enviando..." : "Enviar Candidatura!"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={iniciarDisc}
                  disabled={verificandoDisc}
                  className="rounded-full bg-yellow-400 px-6 py-2.5 text-sm font-bold text-slate-900 shadow transition hover:bg-yellow-300 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {verificandoDisc ? "Verificando..." : "Realizar Teste Disc!!"}
                </button>
              )}
            </div>
          </form>
        )}
      </Cartao>
    </Pagina>
  );
}
