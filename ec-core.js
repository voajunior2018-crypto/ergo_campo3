/* ============================================================
   EC-CORE · núcleo compartilhado do ErgoCampo
   ------------------------------------------------------------
   Uma única fonte de verdade no aparelho:
     ec_projeto_v1  → projeto (empresa avaliada) → setores → GHEs
                      cada GHE guarda a varredura E os resultados
                      das avaliações (iluminância, conforto, NIOSH,
                      Corlett), permitindo o relatório consolidado.
     ec_brand       → marca do profissional (sai nos PDFs)
     ec_ctx         → GHE ativo (contexto passado entre as telas)
   Migração automática: se existir o antigo 'voaseg_v1' (varredura
   isolada), ele é importado na primeira carga e preservado.
   ============================================================ */
(function(){
  const K_PROJ='ec_projeto_v1', K_BRAND='ec_brand', K_CTX='ec_ctx', K_LEGADO='voaseg_v1';

  function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,6); }
  function esc(s){ return (s==null?'':String(s)).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }
  function hoje(){ const d=new Date(); return String(d.getDate()).padStart(2,'0')+'/'+String(d.getMonth()+1).padStart(2,'0')+'/'+d.getFullYear(); }

  /* ---------- projeto ---------- */
  let _proj=null;
  function novoProjeto(){ return {empresa:'',resp:'',dataRef:'',setores:[]}; }
  function migrarLegado(p){
    try{
      const leg=JSON.parse(localStorage.getItem(K_LEGADO)||'null');
      if(leg && Array.isArray(leg.setores) && leg.setores.length){
        leg.setores.forEach(s=>{
          (s.ghes||[]).forEach(g=>{ if(!g.resultados) g.resultados={}; });
          p.setores.push(s);
        });
        p._migrado=true;
      }
    }catch(e){}
    return p;
  }
  function proj(){
    if(_proj) return _proj;
    try{ _proj=JSON.parse(localStorage.getItem(K_PROJ)||'null'); }catch(e){ _proj=null; }
    if(!_proj){ _proj=migrarLegado(novoProjeto()); salvar(); }
    if(!Array.isArray(_proj.setores)) _proj.setores=[];
    return _proj;
  }
  function salvar(){
    try{ localStorage.setItem(K_PROJ,JSON.stringify(_proj)); return true; }
    catch(e){ alert('Não foi possível salvar (armazenamento cheio). Exporte um backup no painel e libere espaço.'); return false; }
  }

  /* ---------- setores e GHEs ---------- */
  function novoSetor(nome){ const s={id:uid(),nome:nome,ghes:[]}; proj().setores.push(s); salvar(); return s; }
  function novoGhe(setorId,nome){
    const s=proj().setores.find(x=>x.id===setorId); if(!s) return null;
    const g={id:uid(),nome:nome,setor_func:'',efetivo:'',obsGeral:'',resp:{},resultados:{}};
    s.ghes.push(g); salvar(); return g;
  }
  function findGhe(gheId){
    for(const s of proj().setores){
      const g=(s.ghes||[]).find(x=>x.id===gheId);
      if(g){ if(!g.resultados) g.resultados={}; return {setor:s,ghe:g}; }
    }
    return null;
  }

  /* ---------- contexto ativo (GHE em avaliação) ---------- */
  function ctxId(){
    const u=new URLSearchParams(location.search).get('ghe');
    if(u){ try{localStorage.setItem(K_CTX,u);}catch(e){} return u; }
    try{ return localStorage.getItem(K_CTX)||null; }catch(e){ return null; }
  }
  function setCtx(id){ try{ id?localStorage.setItem(K_CTX,id):localStorage.removeItem(K_CTX);}catch(e){} }
  function ctx(){ const id=ctxId(); return id?findGhe(id):null; }

  /* ---------- resultados das avaliações ---------- */
  // Tipos que aceitam VÁRIOS registros por GHE (várias tarefas, vários ambientes)
  const MULTI=['niosh','iluminancia'];
  function arr(res,tipo){ // normaliza: registro antigo (objeto único) vira lista de 1
    const v=(res||{})[tipo];
    if(v==null) return [];
    return Array.isArray(v)?v:[v];
  }
  function salvarResultado(gheId,tipo,dados){
    const f=findGhe(gheId); if(!f) return false;
    dados.quando=hoje();
    if(MULTI.includes(tipo)){
      const lista=arr(f.ghe.resultados,tipo); lista.push(dados);
      f.ghe.resultados[tipo]=lista;
    }
    else f.ghe.resultados[tipo]=dados;
    return salvar();
  }
  function removerResultado(gheId,tipo,idx){
    const f=findGhe(gheId); if(!f) return false;
    if(MULTI.includes(tipo)){ const l=arr(f.ghe.resultados,tipo); l.splice(idx,1); f.ghe.resultados[tipo]=l; }
    else delete f.ghe.resultados[tipo];
    return salvar();
  }


  /* ---------- FICHA DE VARREDURA — fonte única dos 6 eixos + anexos ----------
     Usada pela varredura (preenchimento) e pelo relatório consolidado
     (transcrição integral para AEP/AET). ---------- */
  const EIXOS = [
 {n:"1",t:"Mobiliário",sub:"NR-17 · 17.6",tipo:"check",itens:[
   {x:"Mobiliário possui regulagens que atendem ao efetivo do GHE",r:"17.6.1"},
   {x:"Tarefa permite alternar sentado/em pé? Posto favorece a alternância",r:"17.6.2"},
   {x:"Plano de trabalho: altura/superfície compatíveis com tarefa, olhos e assento",r:"17.6.3 “b”"},
   {x:"Área de trabalho na zona de alcance manual e de fácil visualização",r:"17.6.3 “c”"},
   {x:"Sentado: espaço para pernas/pés; pés apoiados (ou apoio de pés)",r:"17.6.3 “d” · 17.6.4"},
   {x:"Em pé: espaço para os pés na base; assento para pausas disponível",r:"17.6.3 “e”"},
   {x:"Assento: altura ajustável, ajustes acessíveis e operantes, base plana, borda arredondada, apoio lombar",r:"17.6.6"},
   {x:"Conservação: regulagem travada/quebrada anotada (equivale a ausente → FeC)",r:"17.6.1 c/c 1.5.5.2"},
 ]},
 {n:"2",t:"Máquinas, Equipamentos e Ferramentas",sub:"NR-17 · 17.7",tipo:"check",itens:[
   {x:"Máquinas/equipamentos em consonância com NR-12 (comandos, acionamentos)",r:"17.7.1"},
   {x:"Posto da máquina permite postura adequada e alcance sem torção/flexão excessiva",r:"17.7"},
   {x:"Monitor: ajuste de altura/distância/inclinação; legível; sem reflexos",r:"17.7.3"},
   {x:"Teclado e mouse posicionáveis, com mobilidade na superfície",r:"17.7.3"},
   {x:"Notebook em uso não eventual: teclado, mouse ou tela adaptados",r:"17.7.3"},
   {x:"Suporte de documentos quando há leitura para digitação",r:"17.7"},
   {x:"Ferramenta/equipamento pesado: dispositivo de sustentação ou equivalente",r:"17.7.4"},
   {x:"Ferramenta: sem compressão de palma/dedos; vibração mão-braço controlada",r:"17.7.5"},
   {x:"Empunhadura adequada à tarefa e ao uso de luvas",r:"17.7.6"},
   {x:"Acionamento repetitivo (gatilho/pedal/botão)? → marcar família no Eixo 5",r:"17.7 c/c 11228-3"},
 ]},
 {n:"3",t:"Condições Ambientais de Conforto",sub:"NR-17 · 17.8",tipo:"check",medicao:true,laudos:true,itens:[
   {x:"Iluminação apropriada à atividade (natural/artificial, geral/suplementar)",r:"17.8.1"},
   {x:"Sem ofuscamento, reflexos incômodos, sombras ou contrastes excessivos",r:"17.8.2"},
   {x:"MEDIR (interno): iluminância NHO-11 — IM tarefa + entorno",r:"17.8 c/c NHO-11",flag:true},
   {x:"MEDIR (interno): ruído de fundo — trabalho intelectual ≤ 65 dB(A)",r:"17.8.4.1.1",flag:true},
   {x:"MEDIR (interno): temperatura / velocidade do ar / umidade",r:"17.8.4.2",flag:true},
   {x:"Agentes físicos como risco à saúde: gradados no PGR/NR-09 — só remissão",r:"NR-01 c/c NR-09"},
   {x:"Piso/circulação: desníveis, irregularidade, escorregadio induzindo postura/marcha",r:"17.8 c/c NR-08"},
 ]},
 {n:"4",t:"Organização do Trabalho",sub:"NR-17 · 17.4",tipo:"check",dados:true,itens:[
   {x:"Metas/normas de produção compatíveis (registrar meta e produção real)",r:"17.4.2 “a”"},
   {x:"Modo operatório não impõe posturas/gestos/esforços lesivos",r:"17.4.2 “b”"},
   {x:"Ritmo imposto (máquina/esteira/fila/meta)? Registrar cadência e ciclo",r:"17.4.2 “c”/“e”"},
   {x:"Conteúdo: monotonia/repetitividade; variação possível?",r:"17.4.2 “f”"},
   {x:"Pausas: existem? estruturadas? suficientes? (anotar como são de fato)",r:"17.4"},
   {x:"Jornada efetiva: extras habituais, turno, noturno → multiplicadores OCRA/NIOSH",r:"17.4 c/c CLT"},
   {x:"Percepções sobre relação de trabalho → NÃO gradar aqui: remeter ao Eixo 6",r:"Regra ErgoCampo"},
 ]},
 {n:"5",t:"Manuseio de Cargas · Biomecânico",sub:"Triagem F · D · Fo — NR-17 17.5",tipo:"triagem",familias:[
   {f:"Levantar / transportar / despejar cargas",m:"NIOSH · NBR ISO 11228-1"},
   {f:"Empurrar / puxar (carrinhos, paleteiras)",m:"Liberty Mutual / KIM-PP · 11228-2"},
   {f:"Movimentos repetitivos de MMSS",m:"OCRA Checklist · 11228-3"},
   {f:"Posturas mantidas / forçadas (picos)",m:"REBA / RULA · ISO 11226"},
   {f:"Postura variável ao longo do turno",m:"OWAS + REBA nos picos"},
   {f:"Posto informatizado reprovado no eixo 1/2",m:"ROSA"},
 ]},
 {n:"6",t:"Fatores Psicossociais",sub:"NR-01 c/c Portaria MTE 1.419/2024",tipo:"check",itens:[
   {x:"Instrumento psicossocial ErgoCampo aplicado (18 dimensões · P75 → IE)",r:"N ≥ 3 · anonimato ok"},
   {x:"N < 3: agrupamento interfuncional OU abordagem qualitativa (IEq) registrada",r:"Regra ErgoCampo"},
   {x:"Comportamentos ofensivos: canal de denúncia verificado; regra própria aplicada",r:"Lei 14.457/2022"},
   {x:"Verbalizações registradas na ficha (citação fiel, sem identificação)",r:"17.3.1 c/c LGPD"},
 ]},
 {n:"A1",t:"Anexo I · Operador de Checkout",sub:"Só se o GHE for caixa de supermercado · numeração por seção (confira na cópia oficial)",tipo:"check",opcional:true,itens:[
   {x:"Posto atende às medidas antropométricas de 90% dos trabalhadores, compatibilizando visão e manipulação",r:"An.I · Posto a"},
   {x:"Assegura postura confortável sentado E em pé, com boa posição dos membros superiores e inferiores nas duas situações",r:"An.I · Posto b"},
   {x:"Respeita ângulos-limite e trajetórias naturais dos movimentos; evita flexão e torção do tronco",r:"An.I · Posto c"},
   {x:"Espaço adequado para livre movimentação e para a cadeira, permitindo alternância sentado/em pé",r:"An.I · Posto d"},
   {x:"Cadeira com assento e encosto de apoio lombar, estofamento de densidade adequada, ajustável à estatura",r:"An.I · Posto e"},
   {x:"Apoio para os pés, independente da cadeira",r:"An.I · Posto f"},
   {x:"Esteira eletromecânica presente em checkout de 2,70 m ou mais de comprimento",r:"An.I · Posto g"},
   {x:"Sistema de comunicação com pessoal de apoio e supervisão",r:"An.I · Posto h"},
   {x:"Mobiliário sem quinas vivas ou rebarbas; fixações (pregos/rebites/parafusos) sem risco de acidente",r:"An.I · Posto i"},
   {x:"Equipamentos favorecem os movimentos sem força/pressão/preensão/flexão/extensão/torção excessivas",r:"An.I · Equip. a"},
   {x:"Equipamentos posicionados dentro do alcance manual e visual do operador",r:"An.I · Equip. b"},
   {x:"Proteção contra acidentes mecânicos e elétricos no checkout; equipamentos em bom funcionamento",r:"An.I · Equip. c/d"},
   {x:"Iluminação, ruído e conforto térmico conforme NR-17; proteção contra outros riscos químicos/físicos",r:"An.I · Ambiente a"},
   {x:"Proteção contra correntes de ar, vento ou grandes variações climáticas, quando necessário",r:"An.I · Ambiente b"},
   {x:"Superfícies opacas que evitem reflexos incômodos no campo visual",r:"An.I · Ambiente c"},
   {x:"Medidas contra uso de força muscular excessiva na manipulação (embalagens, tecnologia, código alternativo, pessoal auxiliar)",r:"An.I · Manip. 1"},
   {x:"Mecanismos auxiliares para mercadorias de grande volume ou excesso de peso",r:"An.I · Manip. 2"},
   {x:"Ensacamento não incorporado ao ciclo: ao menos 1 ensacador a cada 3 checkouts, ou ensacamento facilitado ao cliente",r:"An.I · Manip. 3"},
   {x:"Pesagem só se: balança frontal e próxima, nivelada, continuidade (até 2 cm), teclado a no máx. 45 cm da borda interna, código de até 8 dígitos",r:"An.I · Manip. 4"},
   {x:"Atendimento a idoso/gestante/PcD/incapacidade momentânea: pessoal auxiliar quando o operador solicitar",r:"An.I · Manip. 5"},
   {x:"Nº de checkouts abertos e de operadores compatível com o fluxo (apoio/substituição, filas únicas, caixas especiais, pausas, rodízio)",r:"An.I · Organiz. 1"},
   {x:"Saídas do posto para necessidades fisiológicas a qualquer momento (mediante comunicação)",r:"An.I · Organiz. 2"},
   {x:"Vedada avaliação de desempenho por nº de mercadorias/compras para remuneração ou premiação",r:"An.I · Organiz. 3"},
   {x:"Operador não executa tarefa de segurança patrimonial; apenas verifica as mercadorias",r:"An.I · Organiz. 4"},
   {x:"Crachá de identificação com nome/sobrenome escolhido pelo próprio trabalhador",r:"An.I · Psicoss. 1"},
   {x:"Vedado obrigar vestimenta, propaganda ou maquiagem temática que cause constrangimento",r:"An.I · Psicoss. 2"},
   {x:"Treinamento de no mín. 2 h até o 30º dia de admissão, reciclagem anual (2 h), na jornada, com material didático",r:"An.I · Formação"},
   {x:"Trabalhadores informados com antecedência sobre mudanças no processo de trabalho",r:"An.I · Formação"},
 ]},
 {n:"A2",t:"Anexo II · Teleatendimento / Telemarketing",sub:"Só se o GHE for call center · numeração por seção (confira na cópia oficial)",tipo:"check",opcional:true,itens:[
   {x:"Monitor e teclado em superfícies com regulagem independente (ou superfície única com regulagem vertical de ao menos 26 cm)",r:"An.II · Mobil. a/b"},
   {x:"Bancada: profundidade mín. 75 cm (sem consulta) ou 90 cm (com consulta); largura 90/100 cm; alcance manual até 65 cm por lado",r:"An.II · Mobil. c/d"},
   {x:"Plano de trabalho com bordas arredondadas",r:"An.II · Mobil. e"},
   {x:"Superfícies reguláveis em altura (intervalo mínimo de 13 cm), permitindo apoio das plantas dos pés no piso",r:"An.II · Mobil. f"},
   {x:"Mouse apoiado na mesma superfície do teclado, em área de fácil alcance",r:"An.II · Mobil. g"},
   {x:"Espaço sob a superfície: profundidade livre de ao menos 45 cm nos joelhos e 70 cm nos pés",r:"An.II · Mobil. h"},
   {x:"Apoio para os pés quando não alcançam o piso, ajustável, inclinável e antiderrapante",r:"An.II · Mobil. i"},
   {x:"Cadeira: 5 pés com rodízios; estofamento 40–50 kg/m³; altura 37–50 cm; profundidade 38–46 cm; encosto ajustável com apoio lombar; braços reguláveis 20–25 cm",r:"An.II · Mobil. j"},
   {x:"Headset individual, fornecido gratuitamente, permite alternar a orelha; higienizado e substituído quando com defeito/desgaste",r:"An.II · Equip. 1"},
   {x:"Headset com ajuste individual do volume e proteção contra choques acústicos e ruídos de alta intensidade",r:"An.II · Equip. 1.3"},
   {x:"Monitor frontal, com regulagem da tela à iluminação do ambiente, sem reflexos incômodos",r:"An.II · Equip. 3"},
   {x:"Novo método/dispositivo tecnológico precedido de análise ergonômica prévia, com capacitação e adaptação",r:"An.II · Equip. 4"},
   {x:"Ruído conforme NBR 10152: até 65 dB(A) e curva NC não superior a 60 dB",r:"An.II · Ambiente a"},
   {x:"Índice de temperatura efetiva entre 20 e 23 °C",r:"An.II · Ambiente b"},
   {x:"Velocidade do ar não superior a 0,75 m/s",r:"An.II · Ambiente c"},
   {x:"Umidade relativa do ar não inferior a 40%",r:"An.II · Ambiente d"},
   {x:"Qualidade do ar interior (ANVISA RE-9 / Portaria MS 3.523); climatização homogênea; documentação disponível à fiscalização",r:"An.II · Ambiente e"},
   {x:"Sem atividade em domingos/feriados sem autorização; ao menos um repouso semanal coincidente com domingo por mês",r:"An.II · Organiz. 1"},
   {x:"Tempo efetivo de teleatendimento de no máx. 6 h/dia (pausas incluídas) e 36 h/semana",r:"An.II · Organiz. tempo"},
   {x:"Duas pausas de 10 min contínuos, fora do posto, após os primeiros e antes dos últimos 60 min de trabalho",r:"An.II · Organiz. pausas"},
   {x:"Intervalo de repouso/alimentação de 20 min (jornada de 6 h); até 4 h efetivas: 1 pausa de 10 min",r:"An.II · Organiz. intervalo"},
   {x:"Pausas registradas (impresso/eletrônico), disponíveis à fiscalização e ao próprio trabalhador",r:"An.II · Organiz. registro"},
   {x:"Pausa garantida logo após atendimento com ameaça, abuso verbal, agressão ou especialmente desgastante",r:"An.II · Organiz. acolhimento"},
   {x:"Saída do posto para necessidades fisiológicas a qualquer momento; alternância de postura permitida",r:"An.II · Organiz. fisiológicas"},
   {x:"Tempo de atualização de conhecimento e de ajuste do posto contado como jornada normal",r:"An.II · Organiz. jornada"},
   {x:"Monitoramento (mensagens, sinais, tempo de ligação, filas) não usado para acelerar o trabalho; disponível ao operador a seu critério",r:"An.II · Organiz. monitor."},
   {x:"Vedado exigir observância estrita do script; não imputar ao operador interrupções alheias à sua conduta",r:"An.II · Organiz. script"},
   {x:"Monitoramento por escuta/gravação de ligações somente com conhecimento do operador",r:"An.II · Organiz. escuta"},
   {x:"Vedado assédio moral: competição abusiva, adereços/fantasias punitivos, exposição pública das avaliações",r:"An.II · Organiz. assédio"},
   {x:"Diálogos não exigem que o operador forneça o sobrenome ao cliente",r:"An.II · Organiz. privacidade"},
   {x:"Capacitação: 4 h na admissão e reciclagem a cada 6 meses, na jornada, com material didático impresso",r:"An.II · Capacitação"},
   {x:"Condições sanitárias e de conforto: sanitários por sexo, local para lanche, armários com chave; água potável (NR-24)",r:"An.II · Sanitárias"},
   {x:"Ambientes de descanso fora do posto, com assentos, água potável e instalações sanitárias",r:"An.II · Sanitárias descanso"},
   {x:"PCMSO reconhece os riscos da AET; vigilância epidemiológica; saúde vocal (micropausas, água, redução de ruído)",r:"An.II · Saúde"},
   {x:"Notificação de doenças relacionadas ao trabalho por CAT",r:"An.II · Saúde CAT"},
   {x:"Mobiliário e condições adaptados para pessoas com deficiência e medidas antropométricas não atendidas",r:"An.II · PcD"},
 ]},
  {n:"F",t:"Fechamento e Encaminhamentos",sub:"Síntese da varredura",tipo:"check",itens:[
   {x:"Todos os itens dos 6 eixos receberam resultado (nenhum campo em branco)",r:"1.5.4.4 NR-01"},
   {x:"Itens PI listados para a matriz de risco do GHE (método no Quadro 8)",r:"Quadro 8"},
   {x:"Fotos/vídeos e verbalizações coletados e referenciados",r:"Anexo de evidências"},
   {x:"Gatilho de AET identificado? (17.3.2 “a”–“d”) — registrar alínea e motivo",r:"17.3.2"},
   {x:"Critério de agrupamento do GHE confirmado em campo (ou exclusão registrada)",r:"1.5.4.3.1"},
 ]},
];

  function eixoAtivado(ghe,E){ if(!ghe||!ghe.resp)return false;
    if(E.tipo==='triagem'){return E.familias.some((f,i)=>{const s=ghe.resp['T'+E.n+'_'+i];return s&&(s.F||s.D||s.Fo||s.obs);});}
    return E.itens.some((it,i)=>{const s=ghe.resp[E.n+'_'+i];return s&&s.v;});
  }

  /* ---------- gatilhos a partir da varredura ----------
     Lê as respostas da ficha (ghe.resp):
       Eixo 3 · item 2 (MEDIR iluminância)  → app.html
       Eixo 3 · itens 3 e 4 (ruído / temperatura) → conforto.html
       Eixo 5 · família 0 (levantar/transportar, F/D/Fo) → niosh.html
       Eixo 5 · qualquer família marcada → corlett.html (mapa de dor)
       Demais famílias → métodos externos (OCRA, REBA/OWAS, ROSA…)   */
  function gatilhos(ghe){
    const r=ghe.resp||{}, res=ghe.resultados||{};
    const pi=k=>{const s=r[k];return !!(s&&s.v==='PI');};
    const fam=k=>{const s=r[k];return !!(s&&(s.F||s.D||s.Fo));};
    const qualquerFam=[0,1,2,3,4,5].some(i=>fam('T5_'+i));
    const G=[
      {id:'iluminancia',nome:'Iluminância (NHO 11)',href:'app.html',ativo:pi('3_2'),feito:arr(res,'iluminancia').length>0},
      {id:'conforto',nome:'Conforto — calor e ruído (NR-17)',href:'conforto.html',ativo:pi('3_3')||pi('3_4'),feito:!!res.conforto},
      {id:'niosh',nome:'NIOSH — levantamento de carga',href:'niosh.html',ativo:fam('T5_0'),feito:arr(res,'niosh').length>0},
      {id:'corlett',nome:'Corlett — mapa de desconforto',href:'corlett.html',ativo:qualquerFam,feito:!!res.corlett},
    ];
    const EXT=[['T5_1','Empurrar/puxar → Liberty Mutual / KIM-PP'],['T5_2','Repetitivos MMSS → OCRA Checklist'],
               ['T5_3','Posturas mantidas → REBA / RULA'],['T5_4','Postura variável → OWAS + REBA'],['T5_5','Posto informatizado → ROSA']];
    const externos=EXT.filter(([k])=>fam(k)).map(([,txt])=>txt);
    return {lista:G, externos:externos,
      pendentes:G.filter(x=>x.ativo&&!x.feito).length,
      concluidos:G.filter(x=>x.ativo&&x.feito).length};
  }

  /* ---------- veredito global do GHE ---------- */
  function veredito(ghe){
    const vr=ghe.varreduraResumo, res=ghe.resultados||{};
    const naoConf=[];
    if(vr&&vr.pi>0) naoConf.push('varredura: '+vr.pi+' PI');
    arr(res,'iluminancia').forEach(r=>{ if(/NÃO/i.test(r.veredito||'')) naoConf.push('iluminância'+(r.ambiente?' ('+r.ambiente+')':'')); });
    if(res.conforto&&/NÃO/i.test(res.conforto.global||'')) naoConf.push('conforto');
    arr(res,'niosh').forEach(n=>{
      const inv=n.inviavel||n.il===Infinity||/INVI/i.test(n.veredito||'');
      if(inv) naoConf.push('NIOSH: tarefa inviável');
      else if(n.il!=null&&n.il>1) naoConf.push('NIOSH IL '+n.il.toFixed(2));
    });
    const semDados=!vr&&!arr(res,'iluminancia').length&&!res.conforto&&!arr(res,'niosh').length&&!res.corlett;
    return {semDados:semDados, conforme:naoConf.length===0, motivos:naoConf};
  }

  /* ---------- marca do profissional ---------- */
  function brand(){ try{return JSON.parse(localStorage.getItem(K_BRAND)||'{}')}catch(e){return{}} }
  function salvarBrand(b){ try{localStorage.setItem(K_BRAND,JSON.stringify(b));return true;}catch(e){alert('Não foi possível salvar a marca (armazenamento cheio).');return false;} }

  /* ---------- exportar / importar (backup do trabalho) ---------- */
  function exportar(){
    const pacote={ergocampo:1,exportadoEm:new Date().toISOString(),projeto:proj(),brand:brand()};
    const blob=new Blob([JSON.stringify(pacote,null,1)],{type:'application/json'});
    const a=document.createElement('a');
    a.href=URL.createObjectURL(blob);
    a.download='ErgoCampo_projeto_'+hoje().replace(/\//g,'-')+'.json';
    a.click(); setTimeout(()=>URL.revokeObjectURL(a.href),4000);
  }
  function importar(file,cb){
    const r=new FileReader();
    r.onload=()=>{
      try{
        const p=JSON.parse(r.result);
        if(!p||p.ergocampo!==1||!p.projeto) throw 0;
        _proj=p.projeto; salvar();
        if(p.brand&&Object.keys(p.brand).length) salvarBrand(p.brand);
        cb&&cb(true);
      }catch(e){ alert('Arquivo inválido. Use um backup exportado pelo próprio ErgoCampo.'); cb&&cb(false); }
    };
    r.readAsText(file);
  }

  /* ---------- apoio às telas de avaliação ---------- */
  // Preenche identificação a partir do projeto/GHE ativo e desenha a faixa de contexto.
  function aplicarContexto(map){
    const c=ctx(); if(!c) return null;
    const p=proj(), b=brand();
    const valores={empresa:p.empresa||'',setor:(c.setor.nome+(c.ghe.setor_func?' · '+c.ghe.setor_func:'')),
                   ghe:c.ghe.nome,data:hoje(),resp:p.resp||b.nome||''};
    Object.keys(map||{}).forEach(campo=>{
      const el=document.getElementById(map[campo]);
      if(el&&!el.value) el.value=valores[campo]||'';
    });
    return c;
  }
  // Ferramenta aberta SEM contexto: oferece vincular a um GHE na hora.
  // Ao escolher, recarrega a mesma página com ?ghe= — entra no fluxo normal.
  function ofertaVinculo(){
    const p=proj();
    const ghes=[];
    p.setores.forEach(s=>(s.ghes||[]).forEach(g=>ghes.push({id:g.id,rot:s.nome+' · '+g.nome})));
    const div=document.createElement('div');
    div.id='ecCtxBar';
    let opts='<option value="">— avaliação avulsa (sem vínculo) —</option>';
    ghes.forEach(g=>opts+='<option value="'+esc(g.id)+'">'+esc(g.rot)+'</option>');
    div.innerHTML=
      '<style>#ecCtxBar{position:sticky;top:0;z-index:60;background:#0d1824;color:#c3d1e2;display:flex;align-items:center;gap:10px;padding:8px 14px;font:600 12.5px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;border-bottom:2px solid #24435c}'+
      '#ecCtxBar select{flex:1;min-width:0;background:#12202e;color:#fff;border:1px solid #24435c;border-radius:8px;padding:7px 9px;font:600 12.5px inherit;font-family:inherit}'+
      '#ecCtxBar a{color:#c3d1e2;text-decoration:none;font-weight:600;font-size:12px;flex:0 0 auto}</style>'+
      '<a href="index.html">‹ Painel</a>'+
      '<span style="flex:0 0 auto;color:#7fd4a6">Vincular a um GHE?</span>'+
      '<select onchange="if(this.value){ location.href=location.pathname+\'?ghe=\'+this.value; }">'+opts+'</select>';
    document.body.insertBefore(div,document.body.firstChild);
  }

  function faixaContexto(c,aoSalvarLabel){
    const div=document.createElement('div');
    div.id='ecCtxBar';
    div.innerHTML=
      '<style>#ecCtxBar{position:sticky;top:0;z-index:60;background:#0d1824;color:#fff;display:flex;align-items:center;gap:10px;padding:9px 14px;font:600 12.5px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;border-bottom:2px solid #1f8a54}'+
      '#ecCtxBar .g{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
      '#ecCtxBar .g b{color:#7fd4a6}#ecCtxBar a{color:#c3d1e2;text-decoration:none;font-weight:600;font-size:12px;flex:0 0 auto}'+
      '#ecCtxBar button{flex:0 0 auto;background:#1f8a54;border:none;color:#fff;font:700 12px inherit;padding:7px 12px;border-radius:8px;cursor:pointer;font-family:inherit}</style>'+
      '<a href="index.html?ghe='+esc(c.ghe.id)+'">‹ Painel</a>'+
      '<div class="g">Avaliando: <b>'+esc(c.ghe.nome)+'</b> · '+esc(c.setor.nome)+'</div>'+
      (aoSalvarLabel?'<button onclick="ecSalvarNoGhe()">'+esc(aoSalvarLabel)+'</button>':'');
    document.body.insertBefore(div,document.body.firstChild);
  }
  function toastOk(msg){
    let t=document.getElementById('ecToast');
    if(!t){ t=document.createElement('div'); t.id='ecToast';
      t.style.cssText='position:fixed;left:50%;bottom:28px;transform:translateX(-50%);background:#12202e;color:#fff;padding:11px 18px;border-radius:10px;font:600 13.5px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Arial,sans-serif;z-index:99;box-shadow:0 6px 20px rgba(0,0,0,.35);opacity:0;transition:opacity .2s;border-left:4px solid #1f8a54';
      document.body.appendChild(t); }
    t.textContent=msg; t.style.opacity='1';
    clearTimeout(t._h); t._h=setTimeout(()=>t.style.opacity='0',2600);
  }

  window.EC={uid,esc,hoje,proj,salvar,arr,removerResultado,EIXOS,eixoAtivado,novoSetor,novoGhe,findGhe,ctx,ctxId,setCtx,
             salvarResultado,gatilhos,veredito,brand,salvarBrand,exportar,importar,
             aplicarContexto,faixaContexto,ofertaVinculo,toastOk};
})();
