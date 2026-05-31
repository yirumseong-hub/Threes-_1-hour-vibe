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
    'background:rgba(0,0,0,0.52);',
    'display:flex;align-items:center;justify-content:center;',
    'z-index:9999;',
  ].join('');

  const safe = currentName.replace(/&/g,'&amp;').replace(/"/g,'&quot;');
  root.innerHTML = `
    <div style="
      background:#faf6f0;border-radius:22px;padding:30px 32px;
      width:min(320px,88vw);text-align:center;
      font-family:'Nunito','Arial Rounded MT Bold',Arial,sans-serif;
      box-shadow:0 10px 48px rgba(0,0,0,0.22);
    ">
      <p style="font-size:12px;color:#9b8e82;font-weight:800;
        letter-spacing:2.5px;margin:0 0 18px;text-transform:uppercase;">
        이름 설정</p>
      <input id="ni-input" type="text" maxlength="12" value="${safe}" style="
        width:100%;border:2.5px solid #ede0d4;border-radius:12px;
        padding:12px 16px;font-size:22px;text-align:center;
        font-family:inherit;font-weight:800;color:#7a6e65;
        outline:none;background:#fff;box-sizing:border-box;
      ">
      <div style="display:flex;gap:10px;margin-top:20px;">
        <button id="ni-cancel" style="
          flex:1;padding:13px;border:none;border-radius:12px;
          background:#ede0d4;color:#9b8e82;font-size:15px;
          font-weight:800;font-family:inherit;cursor:pointer;">취소</button>
        <button id="ni-confirm" style="
          flex:1;padding:13px;border:none;border-radius:12px;
          background:#f76c5e;color:#fff;font-size:15px;
          font-weight:800;font-family:inherit;cursor:pointer;">확인</button>
      </div>
    </div>`;

  document.body.appendChild(root);

  const inp = document.getElementById('ni-input') as HTMLInputElement;
  inp.focus();
  inp.select();
  inp.style.borderColor = '#f76c5e';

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
