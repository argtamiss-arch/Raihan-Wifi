export interface LaravelArtifactFile {
  id: string;
  path: string;
  category: 'Migrations' | 'Models' | 'Controllers' | 'Scheduler & Routes' | 'OpenWrt Shell';
  summary: string;
  code: string;
}

export const LARAVEL_ARTIFACTS: LaravelArtifactFile[] = [
  {
    id: 'mig_users_plans',
    path: 'database/migrations/2026_01_01_000001_create_core_saas_tables.php',
    category: 'Migrations',
    summary: 'Users (admin/operator), Router Models, Plans, Subscriptions, and bKash/Nagad Payments',
    code: `<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->enum('role', ['admin', 'operator'])->default('operator')->after('password');
            $table->string('phone', 24)->nullable()->after('email');
            $table->string('business_name', 120)->nullable()->after('name');
            $table->enum('status', ['active', 'suspended'])->default('active')->after('role');
        });

        Schema::create('router_models', function (Blueprint $table) {
            $table->id();
            $table->string('brand', 60);
            $table->string('model_name', 100);
            $table->string('hardware_version', 60)->default('v1');
            $table->unsignedInteger('min_ram_mb')->default(16);
            $table->unsignedInteger('flash_mb')->default(8);
            $table->string('openwrt_firmware_url', 500)->nullable();
            $table->boolean('is_supported')->default(true);
            $table->timestamps();
        });

        Schema::create('plans', function (Blueprint $table) {
            $table->id();
            $table->string('name', 80);
            $table->string('slug', 80)->unique();
            $table->unsignedInteger('price_bdt')->default(0);
            $table->unsignedInteger('duration_days')->default(30);
            $table->unsignedInteger('max_routers')->default(1);
            $table->unsignedInteger('monthly_voucher_limit')->default(50);
            $table->boolean('is_free')->default(false);
            $table->json('features_json')->nullable();
            $table->timestamps();
        });

        Schema::create('subscriptions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('plan_id')->constrained()->restrictOnDelete();
            $table->timestamp('starts_at');
            $table->timestamp('ends_at');
            $table->unsignedInteger('vouchers_used_this_cycle')->default(0);
            $table->enum('status', ['active', 'expired', 'pending'])->default('active');
            $table->timestamps();
            $table->index(['user_id', 'status']);
        });

        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('plan_id')->constrained()->restrictOnDelete();
            $table->enum('method', ['bkash', 'nagad']);
            $table->string('sender_number', 24);
            $table->string('transaction_id', 64)->unique();
            $table->unsignedInteger('amount_bdt');
            $table->enum('status', ['pending', 'approved', 'rejected'])->default('pending');
            $table->string('admin_note', 255)->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
        Schema::dropIfExists('subscriptions');
        Schema::dropIfExists('plans');
        Schema::dropIfExists('router_models');
    }
};`,
  },
  {
    id: 'mig_hotspot_tables',
    path: 'database/migrations/2026_01_01_000002_create_hotspot_tables.php',
    category: 'Migrations',
    summary: 'Routers, Vouchers, Hotspot Sessions, and Telegram Configs with strict user_id foreign keys',
    code: `<?php

use Illuminate\\Database\\Migrations\\Migration;
use Illuminate\\Database\\Schema\\Blueprint;
use Illuminate\\Support\\Facades\\Schema;

return new class extends Migration {
    public function up(): void
    {
        Schema::create('routers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('router_model_id')->constrained()->restrictOnDelete();
            $table->string('name', 100);
            $table->string('hotspot_title', 120)->nullable();
            $table->string('mac_address', 17);
            $table->string('device_token', 64)->unique();
            $table->string('firmware_info', 160)->nullable();
            $table->timestamp('last_heartbeat_at')->nullable();
            $table->enum('status', ['online', 'offline'])->default('offline');
            $table->timestamps();
            $table->index(['user_id', 'status']);
        });

        Schema::create('vouchers', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('router_id')->nullable()->constrained()->nullOnDelete();
            $table->string('code', 32);
            $table->unsignedInteger('validity_minutes');
            $table->unsignedInteger('download_kbps')->default(5120);
            $table->unsignedInteger('upload_kbps')->default(2048);
            $table->unsignedTinyInteger('max_devices')->default(1);
            $table->enum('status', ['unused', 'active', 'expired'])->default('unused');
            $table->timestamp('activated_at')->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'code']);
            $table->index(['user_id', 'status']);
        });

        Schema::create('hotspot_sessions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('voucher_id')->constrained()->cascadeOnDelete();
            $table->foreignId('router_id')->constrained()->cascadeOnDelete();
            $table->string('client_mac', 17);
            $table->string('client_ip', 45);
            $table->unsignedBigInteger('bytes_in')->default(0);
            $table->unsignedBigInteger('bytes_out')->default(0);
            $table->timestamp('started_at');
            $table->timestamp('expires_at');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
            $table->index(['router_id', 'is_active']);
        });

        Schema::create('telegram_configs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->unique()->constrained()->cascadeOnDelete();
            $table->string('bot_token', 140)->nullable();
            $table->string('chat_id', 64)->nullable();
            $table->boolean('notify_router_offline')->default(true);
            $table->boolean('notify_voucher_used')->default(true);
            $table->boolean('notify_subscription_expiry')->default(true);
            $table->boolean('is_active')->default(false);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('telegram_configs');
        Schema::dropIfExists('hotspot_sessions');
        Schema::dropIfExists('vouchers');
        Schema::dropIfExists('routers');
    }
};`,
  },
  {
    id: 'eloquent_models',
    path: 'app/Models/HotspotModels.php',
    category: 'Models',
    summary: 'Eloquent Models with strict tenant scoping & relationships',
    code: `<?php

namespace App\\Models;

use Illuminate\\Database\\Eloquent\\Model;
use Illuminate\\Database\\Eloquent\\Relations\\BelongsTo;
use Illuminate\\Database\\Eloquent\\Relations\\HasMany;

class Router extends Model
{
    protected $fillable = [
        'user_id', 'router_model_id', 'name', 'hotspot_title',
        'mac_address', 'device_token', 'firmware_info', 'last_heartbeat_at', 'status',
    ];

    protected $casts = ['last_heartbeat_at' => 'datetime'];

    public function owner(): BelongsTo { return $this->belongsTo(User::class, 'user_id'); }
    public function model(): BelongsTo { return $this->belongsTo(RouterModel::class, 'router_model_id'); }
    public function sessions(): HasMany { return $this->hasMany(HotspotSession::class); }
}

class Voucher extends Model
{
    protected $fillable = [
        'user_id', 'router_id', 'code', 'validity_minutes',
        'download_kbps', 'upload_kbps', 'max_devices', 'status', 'activated_at', 'expires_at',
    ];

    protected $casts = ['activated_at' => 'datetime', 'expires_at' => 'datetime'];

    public function owner(): BelongsTo { return $this->belongsTo(User::class, 'user_id'); }
    public function sessions(): HasMany { return $this->hasMany(HotspotSession::class); }
}

class HotspotSession extends Model
{
    protected $fillable = [
        'voucher_id', 'router_id', 'client_mac', 'client_ip',
        'bytes_in', 'bytes_out', 'started_at', 'expires_at', 'is_active',
    ];

    protected $casts = ['started_at' => 'datetime', 'expires_at' => 'datetime', 'is_active' => 'boolean'];

    public function voucher(): BelongsTo { return $this->belongsTo(Voucher::class); }
    public function router(): BelongsTo { return $this->belongsTo(Router::class); }
}`,
  },
  {
    id: 'api_controller',
    path: 'app/Http/Controllers/Api/V1/RouterAgentController.php',
    category: 'Controllers',
    summary: 'REST endpoints: /install/{token}.sh, handshake, heartbeat, and hotspot voucher auth',
    code: `<?php

namespace App\\Http\\Controllers\\Api\\V1;

use App\\Http\\Controllers\\Controller;
use App\\Jobs\\SendTelegramAlertJob;
use App\\Models\\HotspotSession;
use App\\Models\\Router;
use App\\Models\\Subscription;
use App\\Models\\Voucher;
use Illuminate\\Http\\JsonResponse;
use Illuminate\\Http\\Request;
use Illuminate\\Http\\Response;

class RouterAgentController extends Controller
{
    public function installScript(string $deviceToken): Response
    {
        $router = Router::where('device_token', $deviceToken)->firstOrFail();
        $script = view('openwrt.install', [
            'router' => $router,
            'apiBase' => config('app.url'),
        ])->render();

        return response($script, 200, ['Content-Type' => 'text/x-shellscript; charset=utf-8']);
    }

    public function handshake(Request $request): JsonResponse
    {
        $data = $request->validate([
            'device_token' => 'required|string',
            'mac_address' => 'required|string|max:17',
            'firmware_info' => 'nullable|string|max:160',
        ]);

        $router = Router::where('device_token', $data['device_token'])->firstOrFail();
        $router->update([
            'mac_address' => strtoupper($data['mac_address']),
            'firmware_info' => $data['firmware_info'] ?? $router->firmware_info,
            'last_heartbeat_at' => now(),
            'status' => 'online',
        ]);

        return response()->json(['ok' => true, 'router_id' => $router->id]);
    }

    public function heartbeat(Request $request): JsonResponse
    {
        $data = $request->validate([
            'device_token' => 'required|string',
        ]);

        $router = Router::where('device_token', $data['device_token'])->firstOrFail();
        $router->update(['last_heartbeat_at' => now(), 'status' => 'online']);

        $expiredMacs = HotspotSession::where('router_id', $router->id)
            ->where('is_active', true)
            ->where('expires_at', '<=', now())
            ->get()
            ->each(fn ($s) => $s->update(['is_active' => false]))
            ->pluck('client_mac')
            ->values();

        return response()->json([
            'ok' => true,
            'expired_macs' => $expiredMacs,
        ]);
    }

    public function hotspotAuth(Request $request): JsonResponse
    {
        $data = $request->validate([
            'device_token' => 'required|string',
            'voucher_code' => 'required|string|max:32',
            'client_mac' => 'required|string|max:17',
            'client_ip' => 'required|ip',
        ]);

        $router = Router::where('device_token', $data['device_token'])->firstOrFail();
        $sub = Subscription::with('plan')
            ->where('user_id', $router->user_id)
            ->where('status', 'active')
            ->where('ends_at', '>', now())
            ->first();

        if (!$sub) {
            return response()->json(['authorized' => false, 'error' => 'Operator subscription inactive'], 403);
        }

        $voucher = Voucher::where('user_id', $router->user_id)
            ->where('code', strtoupper(trim($data['voucher_code'])))
            ->first();

        if (!$voucher || $voucher->status === 'expired') {
            return response()->json(['authorized' => false, 'error' => 'Invalid or expired voucher'], 403);
        }

        if ($voucher->status === 'unused') {
            if ($sub->vouchers_used_this_cycle >= $sub->plan->monthly_voucher_limit) {
                return response()->json(['authorized' => false, 'error' => 'Monthly voucher quota reached'], 403);
            }
            $voucher->update([
                'status' => 'active',
                'router_id' => $router->id,
                'activated_at' => now(),
                'expires_at' => now()->addMinutes($voucher->validity_minutes),
            ]);
            $sub->increment('vouchers_used_this_cycle');
            SendTelegramAlertJob::dispatch($router->user_id, 'voucher_used', "Voucher {$voucher->code} activated on {$router->name}");
        }

        $activeCount = HotspotSession::where('voucher_id', $voucher->id)->where('is_active', true)->count();
        if ($activeCount >= $voucher->max_devices) {
            return response()->json(['authorized' => false, 'error' => 'Max device limit reached'], 403);
        }

        $session = HotspotSession::create([
            'voucher_id' => $voucher->id,
            'router_id' => $router->id,
            'client_mac' => strtoupper($data['client_mac']),
            'client_ip' => $data['client_ip'],
            'started_at' => now(),
            'expires_at' => $voucher->expires_at,
            'is_active' => true,
        ]);

        return response()->json([
            'authorized' => true,
            'download_kbps' => $voucher->download_kbps,
            'upload_kbps' => $voucher->upload_kbps,
            'session_timeout_seconds' => max(60, now()->diffInSeconds($session->expires_at, false)),
        ]);
    }
}`,
  },
  {
    id: 'scheduler_routes',
    path: 'routes/console.php & routes/api.php',
    category: 'Scheduler & Routes',
    summary: 'Minute-by-minute router offline & expiry check + rate-limited API routes',
    code: `<?php
// routes/api.php
use App\\Http\\Controllers\\Api\\V1\\RouterAgentController;
use Illuminate\\Support\\Facades\\Route;

Route::prefix('v1')->middleware('throttle:120,1')->group(function () {
    Route::post('/router/handshake', [RouterAgentController::class, 'handshake']);
    Route::post('/router/heartbeat', [RouterAgentController::class, 'heartbeat']);
    Route::post('/hotspot/auth', [RouterAgentController::class, 'hotspotAuth']);
});

// routes/console.php (Laravel 11 Scheduler)
use App\\Jobs\\SendTelegramAlertJob;
use App\\Models\\Router;
use App\\Models\\Voucher;
use Illuminate\\Support\\Facades\\Schedule;

Schedule::call(function () {
    Router::where('status', 'online')
        ->where('last_heartbeat_at', '<', now()->subMinutes(3))
        ->each(function (Router $router) {
            $router->update(['status' => 'offline']);
            SendTelegramAlertJob::dispatch($router->user_id, 'router_offline', "Router {$router->name} went offline.");
        });

    Voucher::where('status', 'active')
        ->where('expires_at', '<=', now())
        ->update(['status' => 'expired']);
})->everyMinute();`,
  },
];
