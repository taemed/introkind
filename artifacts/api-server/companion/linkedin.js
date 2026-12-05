// No cookie access, hidden APIs, verification bypass, or simulated device identity.
// This function is injected into the user's real LinkedIn tab using Chrome's API.
export async function linkedinTask(task,stage){
  let clicked=false;
  const sleep=ms=>new Promise(r=>setTimeout(r,ms));
  const norm=s=>(s||"").replace(/\s+/g," ").trim().toLowerCase();
  const visible=e=>e&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=="hidden";
  const all=(root,selector)=>[...root.querySelectorAll(selector)].filter(visible);
  const button=(root,label)=>all(root,"button,[role='button']").find(b=>norm(b.textContent)===label.toLowerCase()&&!b.disabled);
  const wait=async fn=>{for(let i=0;i<35;i++){const v=fn();if(v)return v;await sleep(350);}return null;};
  function gate(){
    if(location.hostname!=="www.linkedin.com"||/\/(checkpoint|challenge|authwall|login|uas|signup)/i.test(location.pathname)||document.querySelector('iframe[src*="captcha"],[id*="captcha"],input[name="session_password"]'))throw new Error("Account verification or sign-in required. Automation stopped.");
    const text=(document.body?.innerText||"").slice(0,12000);
    if(/temporarily restricted|verify your identity|security verification|unusual activity|weekly invitation limit|you.ve reached.*invitation|invitation limit reached/i.test(text))throw new Error("Account verification or restriction detected. Automation stopped.");
    if(document.documentElement.lang&&!/^en\b/i.test(document.documentElement.lang))throw new Error("English-language LinkedIn is required by this private prototype.");
    const expected=new URL(task.linkedinUrl);
    if(location.pathname.replace(/\/$/,"")!==expected.pathname.replace(/\/$/,""))throw new Error("The opened profile does not match the approved profile. Nothing was sent.");
  }
  function profile(){
    const main=document.querySelector("main");const heading=main?.querySelector("h1");
    if(!heading)throw new Error("Could not verify the profile name. Nothing was sent.");
    if(norm(heading.textContent)!==norm(task.contactName))throw new Error(`Profile name differs from approved recipient (${heading.textContent.trim()}). Review the contact. Nothing was sent.`);
    return heading.closest("section")||main;
  }
  function conversation(){
    return all(document,".msg-overlay-conversation-bubble,.msg-convo-wrapper").find(panel=>{
      const names=all(panel,".msg-overlay-bubble-header__title,.msg-entity-lockup__entity-title,h2");
      return names.some(n=>norm(n.textContent)===norm(task.contactName));
    });
  }
  async function openConversation(top){
    let panel=conversation();if(panel)return panel;
    const message=all(top,"button,a").find(e=>norm(e.textContent)==="message"&&!e.disabled);
    if(!message)throw new Error("No direct Message button is available. Introkind will not use InMail, paywalls, or another recipient.");
    message.click();panel=await wait(conversation);
    if(!panel)throw new Error("Could not verify the message conversation recipient. Nothing was sent.");
    return panel;
  }
  try{
    await wait(()=>document.querySelector("main h1"));gate();const top=profile();
    if(task.kind==="connection_request"){
      if(stage==="prepare"){
        if(button(top,"Pending"))throw new Error("An invitation is already pending. No duplicate was sent.");
        let connect=button(top,"Connect");
        if(!connect){
          const more=all(top,"button").find(b=>/^more\b/i.test(b.getAttribute("aria-label")||"")||norm(b.textContent)==="more");
          if(more){more.click();await sleep(400);connect=all(document,'[role="menu"],.artdeco-dropdown__content-inner').flatMap(menu=>all(menu,'[role="menuitem"],button,div[role="button"]')).find(b=>norm(b.textContent)==="connect");}
        }
        if(!connect)throw new Error("No Connect control was found on the approved profile. Nothing was sent.");
        connect.click();
        const dialog=await wait(()=>all(document,'[role="dialog"]').find(d=>button(d,"Add a note")||d.querySelector("textarea[name='message']")));
        if(!dialog)throw new Error("Connection dialog not recognized. Nothing was sent.");
        const add=button(dialog,"Add a note");if(add){add.click();await sleep(300);}
        const input=await wait(()=>dialog.querySelector("textarea[name='message'],textarea#custom-message"));
        if(!input)throw new Error("A personalized note is unavailable. Nothing was sent.");
        if(task.body.length>200||(input.maxLength>0&&task.body.length>input.maxLength))throw new Error("The personalized note exceeds LinkedIn's visible limit. Nothing was sent.");
        const setter=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set;
        setter.call(input,task.body);input.dispatchEvent(new Event("input",{bubbles:true}));input.dispatchEvent(new Event("change",{bubbles:true}));
        if(input.value!==task.body)throw new Error("The note could not be verified. Nothing was sent.");
        return {status:"prepared",detail:"Recipient and personalized note verified."};
      }
      const dialog=all(document,'[role="dialog"]').find(d=>d.querySelector("textarea[name='message'],textarea#custom-message"));
      const note=dialog?.querySelector("textarea[name='message'],textarea#custom-message");
      if(!dialog||!note||note.value!==task.body)throw new Error("The connection draft changed. Nothing was sent.");
      const send=button(dialog,"Send");
      if(!send)throw new Error("The connection Send control is unavailable. Nothing was sent.");
      gate();profile();send.click();clicked=true;
      const confirmed=await wait(()=>button(top,"Pending")||all(document,'[role="alert"],.artdeco-toast-item__message').some(e=>/invitation sent/i.test(e.textContent)));
      return confirmed?{status:"sent",detail:"LinkedIn displayed invitation sent or Pending after submitting the verified note."}:{status:"uncertain",detail:"Send was clicked but LinkedIn did not confirm the invitation. Check the profile before retrying."};
    }
    const panel=await openConversation(top);gate();
    if(stage==="scan"){
      const groups=all(panel,".msg-s-message-group");
      const group=groups.at(-1);
      const author=group?.querySelector(".msg-s-message-group__name,.msg-s-message-group__profile-link");
      if(!author||norm(author.textContent)!==norm(task.contactName))return {status:"scanned",body:""};
      const bodies=all(group,".msg-s-event-listitem__body").map(e=>e.innerText.trim()).filter(Boolean);
      return {status:"scanned",body:bodies.join("\n").slice(0,15000)};
    }
    const editor=panel.querySelector('.msg-form__contenteditable[contenteditable="true"],[contenteditable="true"][role="textbox"]');
    if(!editor)throw new Error("The message composer could not be identified. Nothing was sent.");
    const existing=all(panel,".msg-s-event-listitem__body");
    if(stage==="prepare"){
      if(existing.some(e=>norm(e.innerText)===norm(task.body)))throw new Error("This exact message already appears in the conversation. Check before creating a duplicate.");
      if(editor.innerText.trim())throw new Error("There is an existing unsent draft in this conversation. Review it manually; Introkind will not overwrite it.");
      editor.focus();
      const selection=getSelection(),range=document.createRange();range.selectNodeContents(editor);selection.removeAllRanges();selection.addRange(range);
      document.execCommand("insertText",false,task.body);
      editor.dispatchEvent(new InputEvent("input",{bubbles:true,inputType:"insertText",data:task.body}));
      if(norm(editor.innerText)!==norm(task.body))throw new Error("The composed message could not be verified. Nothing was sent.");
      return {status:"prepared",detail:"Conversation and composed message verified."};
    }
    if(norm(editor.innerText)!==norm(task.body))throw new Error("The message draft changed. Nothing was sent.");
    const send=panel.querySelector("button.msg-form__send-button")||button(panel,"Send");
    if(!send||!visible(send)||send.disabled)throw new Error("The message Send control is unavailable. Nothing was sent.");
    gate();profile();send.click();clicked=true;
    const confirmed=await wait(()=>!editor.innerText.trim()&&all(panel,".msg-s-event-listitem__body").some(e=>norm(e.innerText)===norm(task.body)));
    return confirmed?{status:"sent",detail:"LinkedIn displayed the exact outgoing message and cleared the composer."}:{status:"uncertain",detail:"Send was clicked but delivery was not confirmed. Check the conversation before retrying."};
  }catch(e){return {status:clicked?"uncertain":"failed",detail:e.message||"LinkedIn page was not recognized. Nothing was sent."};}
}
