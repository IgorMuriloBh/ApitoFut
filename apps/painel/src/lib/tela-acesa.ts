import { useEffect } from 'react';

/**
 * Mantém a tela acesa enquanto `ativo`.
 *
 * POR QUE ISTO EXISTE. O jogo dura noventa minutos e o operador toca na
 * tela a cada lance — mas entre um lance e outro passam minutos, e o
 * telefone apaga sozinho em trinta segundos. Na beira do campo isso
 * significa destravar o aparelho com o jogo correndo, e é quando o lance
 * se perde.
 *
 * `navigator.wakeLock` não existe em todo navegador (nem em http sem
 * TLS), e o navegador **solta o lock sozinho** quando a aba é escondida:
 * por isso o `visibilitychange` repede. Onde não existir, silêncio — não
 * há aviso útil a dar sobre algo que o operador não pode resolver.
 */
export function useTelaAcesa(ativo: boolean) {
  useEffect(() => {
    if (!ativo) return;

    // o tipo não está no lib.dom de todas as versões; a checagem em
    // tempo de execução é a que vale
    const api = (
      navigator as Navigator & {
        wakeLock?: { request(tipo: 'screen'): Promise<WakeLockSentinel> };
      }
    ).wakeLock;
    if (!api) return;

    let sentinela: WakeLockSentinel | null = null;
    let descartado = false;

    const pedir = async () => {
      try {
        const s = await api.request('screen');
        // o efeito pode ter sido desmontado enquanto a promessa corria
        if (descartado) {
          void s.release();
          return;
        }
        sentinela = s;
      } catch {
        /* negado ou indisponível: a tela apaga, como antes */
      }
    };

    const aoVoltar = () => {
      if (document.visibilityState === 'visible') void pedir();
    };

    void pedir();
    document.addEventListener('visibilitychange', aoVoltar);

    return () => {
      descartado = true;
      document.removeEventListener('visibilitychange', aoVoltar);
      void sentinela?.release().catch(() => undefined);
    };
  }, [ativo]);
}

const CHAVE = 'apitofut.modoCampo';

/**
 * O modo de campo é preferência do APARELHO, não da conta: o mesmo
 * organizador usa o notebook na secretaria e o telefone na beira do
 * campo, e o que serve num atrapalha no outro. Por isso `localStorage`, e
 * não o perfil do usuário.
 *
 * Sem nada gravado, nasce ligado abaixo de 640 px — quem opera no
 * telefone não precisa descobrir que o modo existe.
 */
export function modoDeCampoInicial(): boolean {
  try {
    const gravado = localStorage.getItem(CHAVE);
    if (gravado === 'sim') return true;
    if (gravado === 'nao') return false;
  } catch {
    /* navegação privada pode recusar o acesso; cai no padrão */
  }
  return window.matchMedia('(max-width: 639px)').matches;
}

export function gravarModoDeCampo(ligado: boolean) {
  try {
    localStorage.setItem(CHAVE, ligado ? 'sim' : 'nao');
  } catch {
    /* sem persistir, o modo continua valendo nesta sessão */
  }
}
