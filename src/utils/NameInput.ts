// HTML 오버레이 기반 이름 입력 팝업
export function openNameInput(
  currentName: string,
  onConfirm: (name: string) => void,
  onCancel?: () => void
): void {
  document.getElementById('ni-root')?.remove();

  const root = document.createElement('div');
  root.id = 'ni-root';
  root.style.cssText = [
    'position:fixed;inset:0;',
    'background:rgba(5,2,13,0.72);',
    'display:flex;align-items:center;justify-content:center;',
    'z-index:9999;',
  ].join('');

  const safe = currentName.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
  // 픽셀 계단 테두리: box-shadow 여러 겹으로 3px 단위 외곽선을 만든다
  const px = (c: string, fill: string) =>
    `box-shadow: 0 -3px 0 0 ${c}, 0 3px 0 0 ${c}, -3px 0 0 0 ${c}, 3px 0 0 0 ${c}, 0 6px 0 0 rgba(0,0,0,.45); background:${fill};`;
  root.innerHTML = `
    <div style="${px('#0d0a14', '#231b35')} padding:24px 24px 22px; width:min(330px,86vw); text-align:center;
      font-family:'Galmuri11',monospace; image-rendering:pixelated; outline:3px solid #ffc93c; outline-offset:-9px;">
      <p style="font-size:12px;color:#ffc93c;margin:6px 0 18px;letter-spacing:2px;">♠ 플레이어 이름 ♠</p>
      <input id="ni-input" type="text" maxlength="12" value="${safe}" style="
        width:100%; border:none; ${px('#0d0a14', '#170d06')} padding:12px 10px; font-size:24px; text-align:center;
        font-family:'GalmuriMono','Galmuri11',monospace; color:#ffcf4a; outline:none; box-sizing:border-box; caret-color:#ff5a6e;">
      <div style="display:flex;gap:16px;margin-top:22px;">
        <button id="ni-cancel" style="flex:1;padding:12px 0;border:none;${px('#0d0a14', '#4a3b82')}
          color:#fff8ec;font-size:12px;font-family:inherit;cursor:pointer;">취소</button>
        <button id="ni-confirm" style="flex:1;padding:12px 0;border:none;${px('#0d0a14', '#e8344e')}
          color:#fff8ec;font-size:12px;font-family:inherit;cursor:pointer;">확인</button>
      </div>
    </div>`;

  document.body.appendChild(root);

  const inp = document.getElementById('ni-input') as HTMLInputElement;
  inp.focus();
  inp.select();
  

  const confirm = () => {
    const name = inp.value.trim() || '플레이어';
    root.remove();
    onConfirm(name);
  };
  const cancel = () => { root.remove(); onCancel?.(); };

  document.getElementById('ni-confirm')!.onclick = confirm;
  document.getElementById('ni-cancel')!.onclick  = cancel;
  root.addEventListener('click', e => { if (e.target === root) cancel(); });
  inp.addEventListener('keydown', e => {
    // Phaser의 KeyboardManager는 window 레벨에서 keydown을 수신한다.
    // stopPropagation()으로 버블링을 차단해 Phaser가 WASD 등을 가로채지 못하게 한다.
    e.stopPropagation();
    if (e.key === 'Enter')  confirm();
    if (e.key === 'Escape') cancel();
  });
}
