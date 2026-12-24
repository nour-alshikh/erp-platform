<?php

namespace App\Modules\HR\Repositories\Interfaces;

use App\Modules\HR\Models\Attendance;
use Illuminate\Database\Eloquent\Collection;

interface AttendanceRepositoryInterface
{
    public function findOrFail(int $id): Attendance;
    public function create(array $data): Attendance;
    public function update(Attendance $attendance, array $data): Attendance;
    /** @return array<int, int> employee id => days marked absent */
    public function absentDays(int $month, int $year): array;
    public function forEmployee(int $employeeId, string $month): Collection;
}
