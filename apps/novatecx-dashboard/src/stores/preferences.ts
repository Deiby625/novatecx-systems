import {create} from 'zustand';
// UI preference only. Area and identity are verified remotely, never authoritative here.
export const usePreferences=create<{collapsed:boolean;toggle:()=>void;reset:()=>void}>(set=>({collapsed:false,toggle:()=>set(s=>({collapsed:!s.collapsed})),reset:()=>set({collapsed:false})}));
