'use client';
import { useState, useTransition } from 'react';
import { useEditor,EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import TextAlign from '@tiptap/extension-text-align';
import { saveChapter } from '../actions';

export default function EbookEditor({chapter,locale}:{chapter:{id:string,title:string,content:any},locale:string}){
 const en=locale==='en';const [title,setTitle]=useState(chapter.title);const [saving,startSaving]=useTransition();const [saved,setSaved]=useState(false);
 const editor=useEditor({extensions:[StarterKit,Underline,Link.configure({openOnClick:false}),TextAlign.configure({types:['heading','paragraph']})],content:chapter.content,immediatelyRender:false,editorProps:{attributes:{class:'prose prose-slate max-w-none min-h-[360px] p-5 focus:outline-none'}}});
 async function save(){
  if(!editor)return;const fd=new FormData();fd.set('chapterId',chapter.id);fd.set('title',title);fd.set('content',JSON.stringify(editor.getJSON()));
  startSaving(async()=>{await saveChapter(fd);setSaved(true);setTimeout(()=>setSaved(false),2500);});
 }
 return <div className="space-y-3">
  <input className="input text-lg font-semibold" value={title} onChange={e=>setTitle(e.target.value)} aria-label={en?'Chapter title':'Titre du chapitre'}/>
  <div className="flex flex-wrap gap-2 rounded-xl border border-canvas-line bg-canvas p-2">
   <button type="button" className="btn-ghost" onClick={()=>editor?.chain().focus().toggleBold().run()}><b>B</b></button>
   <button type="button" className="btn-ghost" onClick={()=>editor?.chain().focus().toggleItalic().run()}><i>I</i></button>
   <button type="button" className="btn-ghost" onClick={()=>editor?.chain().focus().toggleUnderline().run()}><u>U</u></button>
   <button type="button" className="btn-ghost" onClick={()=>editor?.chain().focus().toggleHeading({level:1}).run()}>H1</button>
   <button type="button" className="btn-ghost" onClick={()=>editor?.chain().focus().toggleHeading({level:2}).run()}>H2</button>
   <button type="button" className="btn-ghost" onClick={()=>editor?.chain().focus().toggleBulletList().run()}>• Liste</button>
   <button type="button" className="btn-ghost" onClick={()=>editor?.chain().focus().toggleOrderedList().run()}>1. Liste</button>
   <button type="button" className="btn-ghost" onClick={()=>editor?.chain().focus().setTextAlign('center').run()}>{en?'Center':'Centrer'}</button>
   <button type="button" className="btn-ghost" onClick={()=>editor?.chain().focus().setTextAlign('left').run()}>{en?'Left':'Gauche'}</button>
  </div>
  <div className="rounded-xl border border-canvas-line bg-white"><EditorContent editor={editor}/></div>
  <div className="flex items-center justify-between"><span className="text-xs text-ink-muted">{saved?(en?'Saved':'Enregistré'):saving?(en?'Saving…':'Enregistrement…'):(en?'Remember to save your changes.':'Pensez à enregistrer vos modifications.')}</span><button type="button" onClick={save} disabled={!editor||saving} className="btn-primary">{en?'Save chapter':'Enregistrer le chapitre'}</button></div>
 </div>;
}
