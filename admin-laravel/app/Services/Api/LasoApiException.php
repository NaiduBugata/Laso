<?php

namespace App\Services\Api;

use RuntimeException;

class LasoApiException extends RuntimeException
{
    public function __construct(
        string $message,
        public readonly int $statusCode = 500,
        public readonly string $errorCode = 'API_ERROR',
        public readonly array $details = [],
    ) {
        parent::__construct($message, $statusCode);
    }
}
