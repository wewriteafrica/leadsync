"use client";
import * as React from "react";
import {Eye,EyeSlash} from "@phosphor-icons/react";
import {cn} from "cn";
import {Input} from "@/components/ui/input";

export function PasswordInput({className,...props}:React.ComponentProps<"input">){
  const [visible,setVisible]=React.useState(false);
  return <div className="relative">
    <Input {...props} type={visible?"text":"password"} className={cn("pr-10",className)}/>
    <button
      type="button"
      onClick={()=>setVisible(value=>!value)}
      aria-label={visible?"Hide password":"Show password"}
      aria-pressed={visible}
      className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      {visible?<EyeSlash size={18} weight="bold" aria-hidden="true"/>:<Eye size={18} weight="bold" aria-hidden="true"/>}
    </button>
  </div>;
}
