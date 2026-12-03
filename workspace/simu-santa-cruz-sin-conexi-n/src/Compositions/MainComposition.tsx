import React from 'react';
import { AbsoluteFill, Audio, Sequence } from 'remotion';
import {
  AnimatedTitle,
  Avatar3D,
  GridBackdrop,
  KineticCaptions,
  PhoneMockup,
} from '@framecode/elements';

const GHOST_MODEL = '/workspace/simu-santa-cruz-sin-conexi-n/public/fantasmita-simu.glb';
const MUSIC_AUDIO = '/workspace/simu-santa-cruz-sin-conexi-n/public/musica-alegre-simu.wav';

export const MainComposition: React.FC = () => {
  return (
    <AbsoluteFill style={{ backgroundColor: '#131B36' }}>
      <Sequence from={0} durationInFrames={630}>
        <GridBackdrop
          baseColor="#131B36"
          gridColor="#2A3B68"
          glowColor="#FF7A45"
          cellSize={58}
          particleCount={24}
          showGlow={true}
        />
      </Sequence>

      <Sequence from={0} durationInFrames={630}>
        <Audio
          src={MUSIC_AUDIO}
          volume={0.32}
          startFrom={0}
          role="music"
          ducking={true}
          duckVolume={0.18}
        />
      </Sequence>

      {/* Escena 1: Saludo alegre del fantasmita en Santa Cruz */}
      <Sequence from={0} durationInFrames={99}>
        <Avatar3D
          src={GHOST_MODEL}
          speaking={true}
          talkIntensity={1.15}
          gestureStrength={1.25}
          cameraPreset="full"
          positionPreset="center"
          scale={0.78}
          rotationY={0}
          accentColor="#06B6D4"
          rimLightColor="#FBBF24"
          showBackdropCard={false}
          showSpeechRing={true}
          animationName="talk_and_wave"
        />
      </Sequence>
      <Sequence from={0} durationInFrames={99}>
        <AnimatedTitle
          title="¿Sin internet? ¡Tranqui!"
          subtitle="Simu llega a Santa Cruz de la Sierra"
          accentColor="#F59E0B"
          textColor="#FFFBEB"
          fontSize={54}
          align="center"
          yOffset={-400}
          scale={0.94}
        />
      </Sequence>
      <Sequence from={0} durationInFrames={99}>
        <KineticCaptions
          transcript="¿Te quedaste sin internet? ¡Tranqui!"
          highlightColor="#FBBF24"
          fontSize={36}
          yOffset={395}
        />
      </Sequence>

      {/* Escena 2: Celular sin conexión + Simu listo offline */}
      <Sequence from={99} durationInFrames={105}>
        <Avatar3D
          src={GHOST_MODEL}
          speaking={true}
          talkIntensity={1.1}
          gestureStrength={1.2}
          cameraPreset="full"
          positionPreset="left"
          scale={1.0}
          rotationY={20}
          accentColor="#10B981"
          rimLightColor="#FBBF24"
          showBackdropCard={false}
          showSpeechRing={true}
          animationName="talk_and_wave"
        />
      </Sequence>
      <Sequence from={99} durationInFrames={105}>
        <PhoneMockup
          appName="Simu"
          city="Santa Cruz de la Sierra"
          statusMode="offline"
          screenTitle="Modo Sin Conexión"
          screenSubtitle="Mapas y micros guardados en tu celu"
          badgeText="OFFLINE ACTIVO"
          accentColor="#10B981"
          highlightColor="#F59E0B"
          positionPreset="right"
          scale={1.06}
          yOffset={-26}
        />
      </Sequence>
      <Sequence from={99} durationInFrames={105}>
        <KineticCaptions
          transcript="Ahora podés usar Simu sin conexión."
          highlightColor="#34D399"
          fontSize={34}
          yOffset={405}
        />
      </Sequence>

      {/* Escena 3: Búsqueda de líneas de micros cruceños */}
      <Sequence from={204} durationInFrames={102}>
        <PhoneMockup
          appName="Simu"
          city="Santa Cruz de la Sierra"
          statusMode="search"
          screenTitle="Buscá tu línea de micro"
          screenSubtitle="Más de 120 líneas cruceñas offline"
          badgeText="120+ LÍNEAS"
          items="Línea 18 · Plan 3000 - Centro,Línea 72 · 4to Anillo Norte,Línea 1 · 1er Anillo Express,Línea 9 · Campus UAGRM"
          accentColor="#06B6D4"
          highlightColor="#FBBF24"
          positionPreset="left"
          scale={1.06}
          yOffset={-26}
        />
      </Sequence>
      <Sequence from={204} durationInFrames={102}>
        <Avatar3D
          src={GHOST_MODEL}
          speaking={true}
          talkIntensity={1.1}
          gestureStrength={1.25}
          cameraPreset="full"
          positionPreset="right"
          scale={1.0}
          rotationY={-20}
          accentColor="#06B6D4"
          rimLightColor="#FBBF24"
          showBackdropCard={false}
          showSpeechRing={true}
          animationName="talk_and_wave"
        />
      </Sequence>
      <Sequence from={204} durationInFrames={102}>
        <KineticCaptions
          transcript="Buscá tu línea de micro,"
          highlightColor="#22D3EE"
          fontSize={34}
          yOffset={405}
        />
      </Sequence>

      {/* Escena 4: Recorrido de la línea sobre el mapa de anillos */}
      <Sequence from={306} durationInFrames={99}>
        <Avatar3D
          src={GHOST_MODEL}
          speaking={true}
          talkIntensity={1.1}
          gestureStrength={1.2}
          cameraPreset="full"
          positionPreset="left"
          scale={1.0}
          rotationY={20}
          accentColor="#10B981"
          rimLightColor="#FBBF24"
          showBackdropCard={false}
          showSpeechRing={true}
          animationName="talk_and_wave"
        />
      </Sequence>
      <Sequence from={306} durationInFrames={99}>
        <PhoneMockup
          appName="Simu"
          city="Santa Cruz de la Sierra"
          statusMode="route-map"
          screenTitle="Recorrido Línea 18"
          screenSubtitle="Anillos y avenidas de Santa Cruz"
          badgeText="MAPA OFFLINE"
          pointA="Plan 3000 · Av. Che Guevara"
          pointB="Plaza 24 de Septiembre"
          accentColor="#10B981"
          highlightColor="#F59E0B"
          positionPreset="right"
          scale={1.08}
          yOffset={-26}
        />
      </Sequence>
      <Sequence from={306} durationInFrames={99}>
        <KineticCaptions
          transcript="mirá su recorrido"
          highlightColor="#34D399"
          fontSize={34}
          yOffset={405}
        />
      </Sequence>

      {/* Escena 5: Ruta de Punto A a Punto B */}
      <Sequence from={405} durationInFrames={111}>
        <PhoneMockup
          appName="Simu"
          city="Santa Cruz de la Sierra"
          statusMode="point-to-point"
          screenTitle="Ruta Punto A → Punto B"
          screenSubtitle="Navegación urbana paso a paso"
          badgeText="RUTA A → B"
          pointA="Plaza 24 de Septiembre"
          pointB="Cristo Redentor · 2do Anillo"
          accentColor="#10B981"
          highlightColor="#FF7A45"
          positionPreset="left"
          scale={1.08}
          yOffset={-26}
        />
      </Sequence>
      <Sequence from={405} durationInFrames={111}>
        <Avatar3D
          src={GHOST_MODEL}
          speaking={true}
          talkIntensity={1.15}
          gestureStrength={1.3}
          cameraPreset="full"
          positionPreset="right"
          scale={1.0}
          rotationY={-20}
          accentColor="#F59E0B"
          rimLightColor="#FBBF24"
          showBackdropCard={false}
          showSpeechRing={true}
          animationName="talk_and_wave"
        />
      </Sequence>
      <Sequence from={405} durationInFrames={111}>
        <KineticCaptions
          transcript="y navegá de un punto a otro de la ciudad."
          highlightColor="#FBBF24"
          fontSize={34}
          yOffset={405}
        />
      </Sequence>

      {/* Escena 6: Cierre con fantasmita saludando junto al texto oficial */}
      <Sequence from={516} durationInFrames={114}>
        <Avatar3D
          src={GHOST_MODEL}
          speaking={true}
          talkIntensity={1.15}
          gestureStrength={1.4}
          cameraPreset="full"
          positionPreset="left"
          scale={1.05}
          rotationY={16}
          accentColor="#10B981"
          rimLightColor="#FBBF24"
          showBackdropCard={false}
          showSpeechRing={true}
          animationName="talk_and_wave"
        />
      </Sequence>
      <Sequence from={516} durationInFrames={114}>
        <AnimatedTitle
          title="Simu: tu ciudad, incluso sin internet"
          subtitle="¡Así de fácil! Santa Cruz de la Sierra · Modo Sin Conexión"
          accentColor="#10B981"
          textColor="#FFFFFF"
          fontSize={48}
          align="center"
          xOffset={350}
          yOffset={-30}
          scale={0.96}
        />
      </Sequence>
      <Sequence from={516} durationInFrames={114}>
        <KineticCaptions
          transcript="¡Así de fácil! Con Simu, seguís en camino incluso sin internet."
          highlightColor="#34D399"
          fontSize={32}
          yOffset={415}
        />
      </Sequence>
    </AbsoluteFill>
  );
};
