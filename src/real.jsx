/* ------------------------------------------------------------------ */
/* Validación real en el dispositivo: DNI (PDF417), prueba de vida y   */
/* comparación de cara. Todo corre en el celular; no se envían fotos.  */
/* ------------------------------------------------------------------ */

const BASE_VENDOR = "./vendor/";
let promesaZXing = null, promesaFaceApi = null, promesaMP = null;

function cargarScriptUnaVez(src) {
  return new Promise((ok, mal) => {
    if (document.querySelector(`script[data-src="${src}"]`)) return ok();
    const s = document.createElement("script");
    s.src = src; s.dataset.src = src; s.onload = ok; s.onerror = () => mal(new Error("No se pudo cargar " + src));
    document.head.appendChild(s);
  });
}
function cargarZXing() {
  if (!promesaZXing) promesaZXing = cargarScriptUnaVez(BASE_VENDOR + "zxing/index.js").then(() => {
    window.ZXingWASM.prepareZXingModule({ overrides: { locateFile: (p, pre) => (p.endsWith(".wasm") ? BASE_VENDOR + "zxing/" + p : pre + p) } });
    return window.ZXingWASM;
  });
  return promesaZXing;
}
function cargarFaceApi() {
  if (!promesaFaceApi) promesaFaceApi = cargarScriptUnaVez(BASE_VENDOR + "face-api/face-api.js").then(async () => {
    const f = window.faceapi;
    await f.tf.ready();
    await Promise.all([
      f.nets.ssdMobilenetv1.loadFromUri(BASE_VENDOR + "face-api/model"),
      f.nets.faceLandmark68Net.loadFromUri(BASE_VENDOR + "face-api/model"),
      f.nets.faceRecognitionNet.loadFromUri(BASE_VENDOR + "face-api/model"),
    ]);
    return f;
  });
  return promesaFaceApi;
}
function cargarMediaPipe() {
  if (!promesaMP) promesaMP = import(BASE_VENDOR + "mediapipe/vision_bundle.mjs").then(async (v) => {
    const files = await v.FilesetResolver.forVisionTasks(new URL(BASE_VENDOR + "mediapipe/wasm", location.href).href);
    return v.FaceLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: BASE_VENDOR + "mediapipe/face_landmarker.task", delegate: "GPU" },
      runningMode: "VIDEO", numFaces: 2, outputFaceBlendshapes: true,
    });
  });
  return promesaMP;
}

// Lee los datos del código PDF417 del DNI argentino (formato tarjeta y libreta)
function leerDatosDNI(texto) {
  const partes = texto.split("@").map((x) => x.trim());
  const dni = (partes.find((x) => /^\d{7,8}$/.test(x)) || "").replace(/^0+/, "");
  const tramite = partes.find((x) => /^\d{11}$/.test(x)) || "";
  const letras = partes.filter((x) => /^[A-ZÁÉÍÓÚÑÜ' .-]{2,}$/i.test(x) && !/^[MFX]$/.test(x));
  return dni ? { dni, tramite, apellido: letras[0] || "", nombre: letras[1] || "" } : null;
}

function usarCamara(modo) {
  const video = useRef(null);
  const [error, setError] = useState("");
  const [lista, setLista] = useState(false);
  useEffect(() => {
    let stream = null, vivo = true;
    (async () => {
      try {
        if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("sin cámara");
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: modo, width: { ideal: 1920 }, height: { ideal: 1080 } }, audio: false });
        if (!vivo) { stream.getTracks().forEach((t) => t.stop()); return; }
        const v = video.current;
        v.srcObject = stream; v.setAttribute("playsinline", ""); v.muted = true;
        await v.play();
        setLista(true);
      } catch (e) {
        setError(e && e.name === "NotAllowedError" ? "No hay permiso para usar la cámara. Habilitalo en la configuración del navegador." : "No se pudo abrir la cámara de este dispositivo.");
      }
    })();
    return () => { vivo = false; if (stream) stream.getTracks().forEach((t) => t.stop()); };
  }, []);
  return { video, error, lista };
}

function cuadro(video, escala = 1) {
  const c = document.createElement("canvas");
  c.width = Math.round(video.videoWidth * escala); c.height = Math.round(video.videoHeight * escala);
  c.getContext("2d").drawImage(video, 0, 0, c.width, c.height);
  return c;
}

async function caraDeImagen(fuente) {
  const f = await cargarFaceApi();
  const todas = await f.detectAllFaces(fuente, new f.SsdMobilenetv1Options({ minConfidence: 0.35 })).withFaceLandmarks().withFaceDescriptors();
  if (!todas.length) return null;
  return todas.sort((a, b) => b.detection.box.area - a.detection.box.area)[0].descriptor;
}

function PantallaCamara({ titulo, children, video, espejo, cancelar, pie }) {
  return (
    <div className="absolute inset-0 z-20 flex flex-col text-white" style={{ background: "#0b1f36" }} role="dialog" aria-label={titulo}>
      <div className="px-5 pt-5 pb-3"><p className="text-xl font-bold">{titulo}</p>{children}</div>
      <div className="relative flex-1 min-h-0 mx-4 rounded-2xl overflow-hidden" style={{ background: "#000" }}>
        <video ref={video} className="absolute inset-0 w-full h-full object-cover" style={espejo ? { transform: "scaleX(-1)" } : {}} playsInline muted />
        {pie && <div className="absolute inset-0 pointer-events-none">{pie}</div>}
      </div>
      <div className="px-5 py-4 flex flex-col gap-2">
        <p className="va-13 text-center" style={{ color: "#c5dcf0" }}>Las imágenes se procesan en este dispositivo y no se envían a ningún servidor.</p>
        <button type="button" onClick={cancelar} className="py-3 text-base font-semibold underline">Cancelar</button>
      </div>
    </div>
  );
}

function EscanerDNI({ listo, cancelar }) {
  const { video, error, lista } = usarCamara("environment");
  const [msj, setMsj] = useState("Cargando el lector (la primera vez tarda unos segundos)...");
  const [archivoErr, setArchivoErr] = useState("");
  const input = useRef(null);
  const hecho = useRef(false);

  const procesar = async (lienzo, datos) => {
    hecho.current = true;
    setMsj("Código leído. Buscando la foto del DNI...");
    const desc = await caraDeImagen(lienzo);
    listo({ ...datos, descriptor: desc });
  };

  useEffect(() => {
    if (!lista) return;
    let vivo = true, t = null;
    cargarZXing().then((Z) => {
      if (!vivo) return;
      setMsj("Apuntá al frente del DNI, donde está el código de barras ancho. Que entre entero y con buena luz.");
      cargarFaceApi().catch(() => {});
      const ciclo = async () => {
        if (!vivo || hecho.current) return;
        const v = video.current;
        if (v && v.videoWidth) {
          const c = cuadro(v);
          const img = c.getContext("2d").getImageData(0, 0, c.width, c.height);
          try {
            const r = await Z.readBarcodes(img, { formats: ["PDF417"], tryHarder: true, maxNumberOfSymbols: 1 });
            const d = r[0] && r[0].isValid && leerDatosDNI(r[0].text);
            if (d && vivo && !hecho.current) return procesar(c, d);
          } catch (e) { /* sigue intentando */ }
        }
        t = setTimeout(ciclo, 250);
      };
      ciclo();
    }).catch(() => setMsj("No se pudo cargar el lector. Revisá la conexión."));
    return () => { vivo = false; clearTimeout(t); };
  }, [lista]);

  const desdeArchivo = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setArchivoErr(""); setMsj("Leyendo la foto...");
    try {
      const Z = await cargarZXing();
      const bmp = await createImageBitmap(file);
      const c = document.createElement("canvas"); c.width = bmp.width; c.height = bmp.height;
      c.getContext("2d").drawImage(bmp, 0, 0);
      const r = await Z.readBarcodes(c.getContext("2d").getImageData(0, 0, c.width, c.height), { formats: ["PDF417"], tryHarder: true, maxNumberOfSymbols: 1 });
      const d = r[0] && r[0].isValid && leerDatosDNI(r[0].text);
      if (!d) { setArchivoErr("No encontré el código del DNI en esa foto. Probá con otra más nítida."); return; }
      procesar(c, d);
    } catch (err) { setArchivoErr("No pude leer esa foto."); }
  };

  return (
    <PantallaCamara titulo="Escaneá tu DNI" video={video} cancelar={cancelar}
      pie={<div className="absolute left-[6%] right-[6%] top-1/2 -translate-y-1/2 rounded-xl" style={{ aspectRatio: "1.58", border: "3px solid #74acdf", boxShadow: "0 0 0 2000px rgba(0,0,0,.35)" }} />}>
      <p className="text-sm mt-1" style={{ color: "#c5dcf0" }} aria-live="polite">{error || msj}</p>
      {(error || lista) && (
        <>
          <input ref={input} type="file" accept="image/*" className="hidden" onChange={desdeArchivo} />
          <button type="button" onClick={() => input.current && input.current.click()} className="mt-2 text-sm font-semibold underline">O subí una foto del frente del DNI</button>
          {archivoErr && <p className="va-13 mt-1" style={{ color: "#ffd18a" }}>{archivoErr}</p>}
        </>
      )}
    </PantallaCamara>
  );
}

// Prueba de vida: parpadear y girar la cabeza, en orden al azar. Después se toma la cara de frente.
function SelfieReal({ listo, cancelar }) {
  const { video, error, lista } = usarCamara("user");
  const orden = useRef(Math.random() < 0.5 ? ["parpadeo", "giro"] : ["giro", "parpadeo"]);
  const [paso, setPaso] = useState(0);
  const [msj, setMsj] = useState("Cargando la prueba de vida (la primera vez tarda unos segundos)...");
  const est = useRef({ ojosCerrados: false, girado: false, paso: 0, fin: false });
  const TEXTOS = { parpadeo: "Parpadeá despacio", giro: "Girá la cabeza hacia un costado y volvé" };

  useEffect(() => {
    if (!lista) return;
    let vivo = true, raf = 0;
    Promise.all([cargarMediaPipe(), cargarFaceApi()]).then(([fl]) => {
      if (!vivo) return;
      setMsj("");
      const ciclo = async () => {
        if (!vivo || est.current.fin) return;
        const v = video.current;
        if (v && v.readyState >= 2) {
          const r = fl.detectForVideo(v, performance.now());
          const caras = r.faceLandmarks || [];
          const e = est.current;
          if (caras.length > 1) setMsj("Tiene que haber una sola persona frente a la cámara.");
          else if (!caras.length) setMsj("No te veo. Poné la cara dentro del óvalo.");
          else {
            setMsj("");
            const lm = caras[0];
            const bs = {}; ((r.faceBlendshapes && r.faceBlendshapes[0] && r.faceBlendshapes[0].categories) || []).forEach((c) => { bs[c.categoryName] = c.score; });
            const parp = ((bs.eyeBlinkLeft || 0) + (bs.eyeBlinkRight || 0)) / 2;
            const izq = lm[33], der = lm[263], nariz = lm[1];
            const giro = (nariz.x - izq.x) / ((der.x - izq.x) || 1);
            const actual = orden.current[e.paso];
            if (actual === "parpadeo") {
              if (parp > 0.55) e.ojosCerrados = true;
              else if (e.ojosCerrados && parp < 0.25) { e.ojosCerrados = false; e.paso++; setPaso(e.paso); }
            } else if (actual === "giro") {
              if (giro < 0.3 || giro > 0.7) e.girado = true;
              else if (e.girado && giro > 0.42 && giro < 0.58) { e.girado = false; e.paso++; setPaso(e.paso); }
            } else if (e.paso >= 2 && giro > 0.4 && giro < 0.6 && parp < 0.3) {
              e.fin = true;
              setMsj("Comparando con la foto de tu DNI...");
              const desc = await caraDeImagen(cuadro(v));
              if (!desc) { e.fin = false; setMsj("No pude tomar bien tu cara. Quedate quieto mirando de frente."); }
              else return listo(desc);
            }
          }
        }
        raf = requestAnimationFrame(ciclo);
      };
      ciclo();
    }).catch(() => setMsj("No se pudo cargar la prueba de vida. Revisá la conexión."));
    return () => { vivo = false; cancelAnimationFrame(raf); };
  }, [lista]);

  const instr = paso < 2 ? TEXTOS[orden.current[paso]] : "Ahora mirá de frente, quieto";
  return (
    <PantallaCamara titulo="Prueba de vida" video={video} espejo cancelar={cancelar}
      pie={<div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ width: "62%", aspectRatio: "0.78", borderRadius: "50%", border: `4px solid ${paso >= 2 ? "#3fbf7f" : "#74acdf"}`, boxShadow: "0 0 0 2000px rgba(11,31,54,.45)" }} />}>
      <p className="text-lg font-bold mt-1" aria-live="polite">{error || msj || instr}</p>
      <div className="flex gap-2 mt-2" aria-hidden="true">
        {[0, 1].map((i) => <span key={i} className={"h-2 flex-1 rounded-full " + (i < paso ? "bg-emerald-500" : "bg-slate-600")} />)}
      </div>
    </PantallaCamara>
  );
}

const UMBRAL_OK = 0.5, UMBRAL_DUDA = 0.6;
function distancia(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += (a[i] - b[i]) ** 2; return Math.sqrt(s); }

function IdentidadReal({ s, set, simularRed }) {
  const [escaner, setEscaner] = useState(false);
  const [selfie, setSelfie] = useState(false);
  const [dniLeido, setDniLeido] = useState(null);
  const [cara, setCara] = useState(null); // { d, resultado }
  const persona = dniLeido ? s.padron.find((p) => p.dni === dniLeido.dni) : null;
  const yaVoto = persona && s.votaron[persona.dni];
  const alerta = s.ipUsados >= LIMITE_IP;

  const agregarDemo = () => {
    const p = { dni: dniLeido.dni, nombre: [dniLeido.nombre, dniLeido.apellido].filter(Boolean).join(" ") || "Persona de prueba", prov: "Prueba", dist: "Agregado en la demo", afil: "" };
    set((x) => ({ padron: [p, ...x.padron] }));
  };
  const comparar = (desc) => {
    setSelfie(false);
    if (!dniLeido.descriptor) { setCara({ d: null, resultado: "sinfoto" }); return; }
    const d = distancia(desc, dniLeido.descriptor);
    setCara({ d, resultado: d <= UMBRAL_OK ? "ok" : d <= UMBRAL_DUDA ? "duda" : "no" });
  };
  const puede = persona && cara && (cara.resultado === "ok" || cara.resultado === "duda");
  const similitud = cara && cara.d != null ? Math.max(0, Math.min(100, Math.round((1 - cara.d / 1.2) * 100))) : null;

  return (
    <div className="va-entra">
      {escaner && <EscanerDNI cancelar={() => setEscaner(false)} listo={(d) => { setEscaner(false); setDniLeido(d); setCara(null); }} />}
      {selfie && <SelfieReal cancelar={() => setSelfie(false)} listo={comparar} />}
      <div className={(alerta ? "bg-amber-50 border-amber-300" : "bg-emerald-50 border-emerald-200") + " border-b px-5 py-3"}>
        <p className={"flex gap-2 text-sm font-semibold va-num " + (alerta ? "text-amber-950" : "text-emerald-900")}>
          {alerta ? <AlertTriangle size={19} className="shrink-0 mt-0.5" aria-hidden="true" /> : <ShieldCheck size={19} className="shrink-0 mt-0.5" aria-hidden="true" />}
          {alerta ? `Ya salieron ${s.ipUsados} votos desde esta conexión. Los fiscales recibieron una alerta. Podés votar igual.` : `Conexión verificada: ${s.ipUsados} ${s.ipUsados === 1 ? "voto" : "votos"} desde esta red.`}
        </p>
      </div>
      <div className="px-5 pt-4">
        <Titulo>Validá tu identidad</Titulo>
        <p className="mt-1 text-sm text-slate-600">Con la cámara de tu celular. Nada sale del dispositivo.</p>

        <section className="mt-5 space-y-3">
          <h2 className="font-bold text-lg">1. Tu DNI</h2>
          {!dniLeido ? (
            <Secundario icono={CreditCard} className="w-full min-h-12" onClick={() => setEscaner(true)}>Escanear el DNI con la cámara</Secundario>
          ) : (
            <div className="va-pop rounded-xl bg-sky-50 border border-sky-200 px-3 py-3 text-sm">
              <p className="font-bold flex items-center gap-2"><CheckCircle2 size={18} className="text-emerald-800 shrink-0" aria-hidden="true" />DNI {miles(Number(dniLeido.dni))} leído del código</p>
              {(dniLeido.apellido || dniLeido.nombre) && <p className="mt-1 text-slate-700">{dniLeido.apellido}{dniLeido.nombre ? ", " + dniLeido.nombre : ""}</p>}
              {!dniLeido.descriptor && <p className="mt-1 text-amber-900">No encontré bien la foto en el DNI. Volvé a escanearlo con más luz para poder comparar tu cara.</p>}
              {persona ? (
                <p className="mt-2 text-slate-700 flex items-center gap-2"><MapPin size={16} className="shrink-0" aria-hidden="true" />En el padrón: {persona.dist}, {persona.prov}</p>
              ) : (
                <div className="mt-2 rounded-lg bg-red-50 text-red-900 px-2 py-2">
                  <p>Este DNI no está en el padrón cargado.</p>
                  <button type="button" onClick={agregarDemo} className="mt-1 font-semibold underline">Agregarme al padrón solo para probar</button>
                </div>
              )}
              {yaVoto && <p className="mt-2 text-amber-950 bg-amber-100 rounded-lg px-2 py-2 flex gap-2"><Repeat size={16} className="shrink-0 mt-0.5" aria-hidden="true" />Ya votaste. Si seguís, tu voto nuevo reemplaza al anterior.</p>}
              <button type="button" onClick={() => setEscaner(true)} className="mt-2 text-sm font-semibold underline va-azul-t">Escanear otra vez</button>
            </div>
          )}
        </section>

        <section className="mt-6 pt-5 border-t border-slate-200 space-y-3">
          <h2 className="font-bold text-lg">2. Prueba de vida</h2>
          {!cara ? (
            <>
              <Secundario icono={ScanFace} className="w-full min-h-12" disabled={!persona} onClick={() => setSelfie(true)}>Hacer la prueba de vida (selfie)</Secundario>
              {!persona && <p className="va-13 text-slate-600">Se habilita después de escanear un DNI que esté en el padrón.</p>}
            </>
          ) : (
            <div className={"va-pop rounded-xl px-3 py-3 text-sm " + (cara.resultado === "ok" ? "bg-emerald-50 border border-emerald-300 text-emerald-950" : cara.resultado === "duda" ? "bg-amber-50 border border-amber-300 text-amber-950" : "bg-red-50 border border-red-300 text-red-950")} role="status">
              <p className="font-bold">
                {cara.resultado === "ok" && "Prueba de vida superada. Tu cara coincide con la del DNI."}
                {cara.resultado === "duda" && "Prueba de vida superada, pero la coincidencia con el DNI es dudosa."}
                {cara.resultado === "no" && "Tu cara no coincide con la foto del DNI."}
                {cara.resultado === "sinfoto" && "No hay foto del DNI para comparar. Escanealo de nuevo."}
              </p>
              {similitud != null && <p className="mt-1 va-num">Similitud: {similitud}% (distancia {cara.d.toFixed(2)})</p>}
              {cara.resultado === "duda" && <p className="mt-1">En el sistema real este caso pasa a revisión del proveedor pago o de un operador. En la demo podés seguir.</p>}
              <button type="button" onClick={() => setSelfie(true)} className="mt-2 font-semibold underline">Repetir la prueba</button>
            </div>
          )}
        </section>
        <button type="button" onClick={() => set({ modoSim: true })} className="mt-6 py-2 va-13 font-semibold underline text-slate-600">Usar la validación simulada (sin cámara)</button>
      </div>

      <div className="sticky bottom-0 bg-white border-t border-slate-200 px-5 pt-3 pb-5 mt-6" style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom))" }}>
        <Boton icono={Mail} disabled={!puede}
          onClick={() => set((x) => ({ paso: 2, persona, previo: x.votaron[persona.dni] ? x.votaron[persona.dni].hash : null, f: { ...x.f, dni: persona.dni }, dudosas: (x.dudosas || 0) + (cara.resultado === "duda" ? 1 : 0) }))}>Preparar mi doble sobre</Boton>
      </div>
    </div>
  );
}

