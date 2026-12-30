// Rodada 34 do Brasileirão 2026 e jogos de Palmeiras e Remo da 15ª à 34ª rodada
const NOME={RBB:'Bragantino',SAN:'Santos',CHA:'Chapecoense',MIR:'Mirassol',INT:'Internacional',CFC:'Coritiba',FLA:'Flamengo',GRE:'Grêmio',CAP:'Athletico-PR',VAS:'Vasco',BOT:'Botafogo',CAM:'Atlético-MG',SAO:'São Paulo',COR:'Corinthians',PAL:'Palmeiras',REM:'Remo',CRU:'Cruzeiro',BAH:'Bahia',VIT:'Vitória',FLU:'Fluminense'};
const jogo=(r,s)=>{const[a,p,b,d,h]=s.split(' ');const[g1,g2]=p.split('x');return{r,a,b,g1,g2,d,h}};
const R34=['RBB 2x1 SAN SEG•02/NOV 20H','CHA 1x2 MIR TER•03/NOV 19H30','INT 1x0 CFC TER•03/NOV 21H30','FLA 3x1 GRE QUA•04/NOV 19H30','CAP 1x3 VAS QUA•04/NOV 19H30','BOT 1x0 CAM QUA•04/NOV 21H30','SAO 0x0 COR QUA•04/NOV 21H30','PAL 6x1 REM QUI•05/NOV 19H30','CRU 3x2 BAH QUI•05/NOV 21H30','VIT 0x3 FLU SEX•06/NOV 20H'].map(s=>jogo(34,s));
const TEMP={PAL:'REM 1x1 PAL 10/MAI|PAL 1x1 CRU 16/MAI|FLA 0x3 PAL 23/MAI|PAL 1x0 CHA 31/MAI|CFC 1x3 PAL 22/JUL|PAL 1x2 CAM 26/JUL|VIT 0x4 PAL 29/JUL|PAL 0x0 INT 09/AGO|FLU 3x2 PAL 15/AGO|PAL 4x1 VAS 23/AGO|MIR 1x1 PAL 30/AGO|BOT 0x0 PAL 06/SET|PAL 2x0 SAO 12/SET|GRE 0x0 PAL 20/SET|PAL 1x0 BAH 08/OUT|PAL 4x1 COR 11/OUT|CAP 0x2 PAL 17/OUT|PAL 2x0 RBB 24/OUT|SAN 0x0 PAL 28/OUT|PAL 6x1 REM 05/NOV',
REM:'REM 1x1 PAL 10/MAI|CHA 2x3 REM 17/MAI|REM 1x2 CAP 24/MAI|REM 1x0 SAO 31/MAI|COR 3x0 REM 23/JUL|REM 2x0 VIT 26/JUL|MIR 2x1 REM 29/JUL|REM 2x2 CAM 08/AGO|INT 1x1 REM 17/AGO|FLU 2x1 REM 22/AGO|REM 2x3 CFC 31/AGO|REM 0x1 FLA 06/SET|BAH 2x1 REM 14/SET|REM 1x2 SAN 19/SET|REM 1x1 GRE 07/OUT|VAS 0x0 REM 10/OUT|REM 1x1 RBB 18/OUT|CRU 1x0 REM 23/OUT|REM 2x1 BOT 28/OUT|PAL 6x1 REM 05/NOV'};
for(const k in TEMP)TEMP[k]=TEMP[k].split('|').map((s,i)=>jogo(15+i,s));
const camisa=(n,alt='')=>`<span class="pe"><span class="ca"><img src="d/${n}-m.webp" alt="${alt}"><img src="d/${n}-mc.webp" alt="" loading="lazy"></span></span>`;
const placar=j=>`<span class="pl x"><span>${j.a}<b>${j.g1}</b></span><span><b>${j.g2}</b>${j.b}</span></span>`;
const quando=j=>j.d.replace('•',' • ')+(j.h?' • '+j.h:'');
let avT;const aviso=t=>{let e=document.getElementById('av');if(!e){e=document.createElement('div');e.id='av';e.setAttribute('role','status');document.body.append(e)}e.hidden=false;e.textContent=t;clearTimeout(avT);avT=setTimeout(()=>e.hidden=true,2800)};
document.querySelectorAll('.ro button').forEach(b=>b.onclick=()=>aviso('Neste protótipo, só a rodada 34 está preenchida.'));
parent.postMessage({pagina:location.pathname.split('/').pop()},'*');
