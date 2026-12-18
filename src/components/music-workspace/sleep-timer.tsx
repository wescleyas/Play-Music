import { useEffect, useState } from "react";
import { Moon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { MusicWorkspace } from "@/hooks/use-music-workspace";
import { SLEEP_OPTIONS, sleepDeadline } from "@/lib/sleep-timer";

export function SleepTimer({ player }: { player: MusicWorkspace["player"] }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!player.sleepAt) return;
    const id = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(id);
  }, [player.sleepAt]);
  const left = player.sleepAt ? Math.max(1, Math.ceil((player.sleepAt - Date.now()) / 60000)) : 0;
  const active = !!left || player.sleepEnd;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size={active ? "sm" : "icon"}
          className={active ? "text-primary" : "text-muted-foreground"}
          aria-label={
            left
              ? `Temporizador: pausa em ${left} min`
              : player.sleepEnd
                ? "Temporizador: pausa no fim da música"
                : "Temporizador para dormir"
          }
          title="Temporizador para dormir"
        >
          <Moon size={17} />
          {left ? <span className="text-xs tabular-nums">{left} min</span> : null}
          {player.sleepEnd ? <span className="text-xs">Fim da música</span> : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuLabel>Pausar a música em</DropdownMenuLabel>
        {SLEEP_OPTIONS.map((minutes) => (
          <DropdownMenuItem key={minutes} onSelect={() => player.setSleepAt(sleepDeadline(Date.now(), minutes))}>
            {minutes} minutos
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onSelect={() => player.setSleepEnd(true)}>Fim desta música</DropdownMenuItem>
        {active && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive"
              onSelect={() => {
                player.setSleepAt(null);
                player.setSleepEnd(false);
              }}
            >
              Desligar temporizador
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
