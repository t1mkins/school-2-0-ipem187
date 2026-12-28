// Reserve space immediately, but only reveal the ink for a slow response.
// Text is available to assistive technology without duplicating the bars.
export function placeholder(text, layout='list') {
  const block=document.createElement('div');
  block.className='placeholder placeholder-'+layout;
  block.setAttribute('role','status');
  const message=document.createElement('span');
  message.textContent=text;
  block.append(message);
  for (let i=0;i<(layout==='story'?1:2);i++) {
    const row=document.createElement('div');
    row.setAttribute('aria-hidden','true');
    row.append(document.createElement('i'),document.createElement('i'),document.createElement('i'));
    block.append(row);
  }
  return block;
}
